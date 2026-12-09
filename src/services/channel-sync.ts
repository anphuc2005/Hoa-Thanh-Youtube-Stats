import { and, desc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channelDailyMetrics,
  channelGoogleConnections,
  channels,
  channelVideos,
  syncLogs,
} from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getUsdToVndRate } from "@/services/exchange-rate";
import {
  fetchChannelDailyAnalytics,
  refreshGoogleAccessToken,
} from "@/services/youtube-analytics";
import {
  fetchChannelsBatchByIds,
  fetchLatestVideosForChannel,
} from "@/services/youtube-data";

function formatDateYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function recomputeChannelRollup(channelId: string) {
  const db = getDb();
  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - 35);
  const sinceStr = formatDateYmd(sinceDate);

  const rows = await db
    .select({
      metricDate: channelDailyMetrics.metricDate,
      views: channelDailyMetrics.views,
    })
    .from(channelDailyMetrics)
    .where(
      and(
        eq(channelDailyMetrics.channelId, channelId),
        gte(channelDailyMetrics.metricDate, sinceStr)
      )
    )
    .orderBy(channelDailyMetrics.metricDate);

  const last28 = rows.slice(-28);
  const views28d = last28.reduce((acc, r) => acc + Number(r.views || 0), 0);
  const sparkline28d = last28.map((r) => Number(r.views || 0));
  const latest = rows[rows.length - 1];

  await db
    .update(channels)
    .set({
      views28d,
      latestDayViews: latest ? Number(latest.views) : 0,
      latestDayDate: latest ? latest.metricDate : null,
      sparkline28d,
      lastSyncedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(channels.id, channelId));
}

export async function syncSingleChannel(
  channelId: string,
  options: {
    syncType?: "manual" | "cron_data" | "cron_analytics" | "backfill";
    backfillDays?: number;
  } = {}
): Promise<{ ok: boolean; message: string }> {
  const db = getDb();
  const syncType = options.syncType ?? "manual";
  const backfillDays = options.backfillDays ?? 35;

  const [logRow] = await db
    .insert(syncLogs)
    .values({
      channelId,
      syncType,
      status: "success",
      message: "Đang đồng bộ...",
      startedAt: new Date(),
    })
    .returning();

  try {
    const [channel] = await db
      .select()
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1);

    if (!channel) {
      throw new Error("Không tìm thấy kênh");
    }

    const previousTotalViews = Number(channel.totalViews || 0);

    // 1. Public YouTube Data API v3 sync
    let uploadsPlaylistId: string | null = null;
    if (process.env.YOUTUBE_API_KEY) {
      const [ytChannel] = await fetchChannelsBatchByIds([channel.youtubeChannelId]);
      if (ytChannel) {
        uploadsPlaylistId = ytChannel.uploadsPlaylistId;
        await db
          .update(channels)
          .set({
            title: ytChannel.title,
            avatarUrl: ytChannel.avatarUrl,
            customUrl: ytChannel.customUrl,
            subscriberCount: ytChannel.subscriberCount,
            videoCount: ytChannel.videoCount,
            totalViews: ytChannel.totalViews,
            updatedAt: new Date(),
          })
          .where(eq(channels.id, channelId));

        // Snapshot fallback metric if channel has no Google OAuth connection
        const [conn] = await db
          .select()
          .from(channelGoogleConnections)
          .where(eq(channelGoogleConnections.channelId, channelId))
          .limit(1);

        if (!conn || conn.status !== "connected") {
          const deltaViews =
            previousTotalViews > 0 && ytChannel.totalViews >= previousTotalViews
              ? ytChannel.totalViews - previousTotalViews
              : 0;
          const todayStr = formatDateYmd(new Date());
          await db
            .insert(channelDailyMetrics)
            .values({
              channelId,
              metricDate: todayStr,
              views: deltaViews,
              source: "data_api_snapshot",
            })
            .onConflictDoUpdate({
              target: [channelDailyMetrics.channelId, channelDailyMetrics.metricDate],
              set: {
                views: sql`CASE WHEN ${channelDailyMetrics.source} = 'analytics_api' THEN ${channelDailyMetrics.views} ELSE EXCLUDED.views END`,
              },
            });
        }
      }

      // Sync latest 50 videos
      const latestVideos = await fetchLatestVideosForChannel(
        uploadsPlaylistId,
        channel.youtubeChannelId,
        50
      );

      if (latestVideos.length > 0) {
        for (const v of latestVideos) {
          await db
            .insert(channelVideos)
            .values({
              channelId,
              youtubeVideoId: v.youtubeVideoId,
              title: v.title,
              thumbnailUrl: v.thumbnailUrl,
              publishedAt: new Date(v.publishedAt),
              viewCount: v.viewCount,
              likeCount: v.likeCount,
              commentCount: v.commentCount,
              durationSec: v.durationSec,
              syncedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [channelVideos.channelId, channelVideos.youtubeVideoId],
              set: {
                title: v.title,
                thumbnailUrl: v.thumbnailUrl,
                viewCount: v.viewCount,
                likeCount: v.likeCount,
                commentCount: v.commentCount,
                syncedAt: new Date(),
              },
            });
        }

        // Prune beyond latest 50 videos to preserve Free DB storage
        const keepRows = await db
          .select({ id: channelVideos.id })
          .from(channelVideos)
          .where(eq(channelVideos.channelId, channelId))
          .orderBy(desc(channelVideos.publishedAt))
          .limit(50);

        const keepIds = keepRows.map((r) => r.id);
        if (keepIds.length > 0) {
          await db
            .delete(channelVideos)
            .where(
              and(
                eq(channelVideos.channelId, channelId),
                notInArray(channelVideos.id, keepIds)
              )
            );
        }
      }
    }

    // 2. Private YouTube Analytics API sync (if Google connected)
    const [conn] = await db
      .select()
      .from(channelGoogleConnections)
      .where(eq(channelGoogleConnections.channelId, channelId))
      .limit(1);

    let analyticsNote = "Đã đồng bộ dữ liệu công khai";
    if (conn && (conn.status === "connected" || conn.status === "expiring_soon")) {
      try {
        let accessToken = decryptSecret(conn.encryptedAccessToken);
        const now = new Date();
        if (!conn.tokenExpiresAt || conn.tokenExpiresAt.getTime() <= now.getTime() + 60_000) {
          const refreshToken = decryptSecret(conn.encryptedRefreshToken);
          const refreshed = await refreshGoogleAccessToken(refreshToken);
          accessToken = refreshed.accessToken;
          await db
            .update(channelGoogleConnections)
            .set({
              encryptedAccessToken: encryptSecret(accessToken),
              tokenExpiresAt: new Date(Date.now() + refreshed.expiresIn * 1000),
              updatedAt: new Date(),
            })
            .where(eq(channelGoogleConnections.id, conn.id));
        }

        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(endDate.getDate() - backfillDays);

        const dailyRows = await fetchChannelDailyAnalytics(
          accessToken,
          channel.youtubeChannelId,
          formatDateYmd(startDate),
          formatDateYmd(endDate)
        );

        const { rate } = await getUsdToVndRate();
        for (const row of dailyRows) {
          const revenueVnd = row.revenueUsd * rate;
          const rpmVnd = row.views > 0 ? (revenueVnd / row.views) * 1000 : 0;

          await db
            .insert(channelDailyMetrics)
            .values({
              channelId,
              metricDate: row.metricDate,
              views: row.views,
              watchTimeMinutes: row.watchTimeMinutes,
              subscribersGained: row.subscribersGained,
              subscribersLost: row.subscribersLost,
              revenueUsd: row.revenueUsd.toFixed(4),
              revenueVnd: revenueVnd.toFixed(2),
              rpmVnd: rpmVnd.toFixed(2),
              avgViewDurationSec: row.avgViewDurationSec,
              source: "analytics_api",
            })
            .onConflictDoUpdate({
              target: [channelDailyMetrics.channelId, channelDailyMetrics.metricDate],
              set: {
                views: row.views,
                watchTimeMinutes: row.watchTimeMinutes,
                subscribersGained: row.subscribersGained,
                subscribersLost: row.subscribersLost,
                revenueUsd: row.revenueUsd.toFixed(4),
                revenueVnd: revenueVnd.toFixed(2),
                rpmVnd: rpmVnd.toFixed(2),
                avgViewDurationSec: row.avgViewDurationSec,
                source: "analytics_api",
              },
            });
        }

        // Check 7-day Testing token warning
        const nextStatus =
          conn.refreshTokenExpiresAt &&
          conn.refreshTokenExpiresAt.getTime() - Date.now() < 48 * 3600 * 1000
            ? "expiring_soon"
            : "connected";

        await db
          .update(channelGoogleConnections)
          .set({ status: nextStatus, lastError: null, updatedAt: new Date() })
          .where(eq(channelGoogleConnections.id, conn.id));

        analyticsNote = `Đã đồng bộ Analytics (${dailyRows.length} ngày) & Video`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Lỗi đồng bộ Google Analytics";
        const isExpired =
          msg.includes("invalid_grant") || msg.includes("401") || msg.includes("Token");
        await db
          .update(channelGoogleConnections)
          .set({
            status: isExpired ? "expired" : "error",
            lastError: msg,
            updatedAt: new Date(),
          })
          .where(eq(channelGoogleConnections.id, conn.id));
        analyticsNote = `Cập nhật dữ liệu công khai; Google Analytics lỗi: ${msg}`;
      }
    }

    await recomputeChannelRollup(channelId);

    if (logRow) {
      await db
        .update(syncLogs)
        .set({
          status: "success",
          message: analyticsNote,
          finishedAt: new Date(),
        })
        .where(eq(syncLogs.id, logRow.id));
    }

    return { ok: true, message: analyticsNote };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi đồng bộ không xác định";
    if (logRow) {
      await db
        .update(syncLogs)
        .set({
          status: "error",
          message,
          finishedAt: new Date(),
        })
        .where(eq(syncLogs.id, logRow.id));
    }
    return { ok: false, message };
  }
}

export async function runCronSyncBatch(batchSize = 20): Promise<{
  processed: number;
  results: { channelId: string; ok: boolean; message: string }[];
}> {
  const db = getDb();
  const priorityStatuses = ["Đang Làm", "Đang theo dõi"];

  // Pick oldest synced active channels first
  const candidates = await db
    .select({ id: channels.id })
    .from(channels)
    .where(inArray(channels.status, priorityStatuses))
    .orderBy(sql`${channels.lastSyncedAt} ASC NULLS FIRST`)
    .limit(batchSize);

  const results: { channelId: string; ok: boolean; message: string }[] = [];
  for (const c of candidates) {
    const res = await syncSingleChannel(c.id, {
      syncType: "cron_analytics",
      backfillDays: 7,
    });
    results.push({ channelId: c.id, ...res });
  }

  return { processed: results.length, results };
}
