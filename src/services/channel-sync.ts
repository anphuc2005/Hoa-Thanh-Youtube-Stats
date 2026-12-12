import { and, desc, eq, gte, lte, inArray, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channelDailyMetrics,
  channelGoogleConnections,
  channels,
  channelVideos,
  syncLogs,
} from "@/db/schema";
import { METRIC_SOURCES, reportingDate, shiftDate } from "@/lib/metrics";
import { savePublicStats } from "./public-stats";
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
  return reportingDate(d);
}

export async function recomputeChannelRollup(channelId: string) {
  const db = getDb();
  const today = reportingDate();
  const sinceStr = shiftDate(today, -27);

  const rows = await db
    .select({
      metricDate: channelDailyMetrics.metricDate,
      views: channelDailyMetrics.views,
      source: channelDailyMetrics.source,
    })
    .from(channelDailyMetrics)
    .where(
      and(
        eq(channelDailyMetrics.channelId, channelId),
        gte(channelDailyMetrics.metricDate, sinceStr),
        lte(channelDailyMetrics.metricDate, today),
        inArray(channelDailyMetrics.source, METRIC_SOURCES)
      )
    )
    .orderBy(channelDailyMetrics.metricDate);

  const last28 = rows;
  const views28d = last28.reduce((acc, r) => acc + Number(r.views || 0), 0);
  const byDate = new Map(rows.map(r => [r.metricDate, r.views]));
  const sparkline28d = Array.from({ length: 28 }, (_, i) => byDate.get(shiftDate(sinceStr, i)) ?? null);
  const latest = rows[rows.length - 1];

  await db
    .update(channels)
    .set({
      views28d,
      views28dDays: rows.length,
      viewsEstimated: rows.some(r => r.source === "public_snapshot_v2"),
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

    // Public API quota or an unavailable video list must not block OAuth reports.
    let publicOk = false;
    let publicNote = "Chưa cấu hình YOUTUBE_API_KEY.";
    if (process.env.YOUTUBE_API_KEY) {
      try {
        const observedAt = new Date();
        const [ytChannel] = await fetchChannelsBatchByIds([channel.youtubeChannelId]);
        if (!ytChannel) throw new Error("Kênh không còn công khai.");
        await savePublicStats(channelId, ytChannel, observedAt);
        publicOk = true;
        publicNote = "Đã đồng bộ dữ liệu công khai.";
        await syncChannelVideos(channelId, channel.youtubeChannelId, ytChannel.uploadsPlaylistId);
      } catch {
        publicNote = publicOk ? "Chưa tải được danh sách video." : "Chưa cập nhật được số liệu công khai.";
      }
    }

    // 2. Private YouTube Analytics API sync (if Google connected)
    const [conn] = await db
      .select()
      .from(channelGoogleConnections)
      .where(eq(channelGoogleConnections.channelId, channelId))
      .limit(1);

    let analyticsNote = "";
    let analyticsOk = false;
    if (conn && ["connected", "expiring_soon", "error"].includes(conn.status)) {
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
        const [verifiedHistory] = await db.select({ day: channelDailyMetrics.metricDate }).from(channelDailyMetrics)
          .where(and(eq(channelDailyMetrics.channelId, channelId), inArray(channelDailyMetrics.source, ["analytics_api_v2", "analytics_api_basic"]))).limit(1);
        const startDate = new Date();
        startDate.setDate(endDate.getDate() - (verifiedHistory ? backfillDays : Math.max(365, backfillDays)));

        const dailyRows = await fetchChannelDailyAnalytics(
          accessToken,
          channel.youtubeChannelId,
          formatDateYmd(startDate),
          formatDateYmd(endDate)
        );

        const { rate } = await getUsdToVndRate();
        if (dailyRows.length) {
          const values = dailyRows.map(row => {
            const revenueVnd = row.revenueUsd === null ? null : row.revenueUsd * rate;
            const rpmVnd = revenueVnd !== null && row.views > 0 ? revenueVnd / row.views * 1000 : null;
            return {
              channelId, metricDate: row.metricDate, views: row.views,
              watchTimeMinutes: row.watchTimeMinutes, subscribersGained: row.subscribersGained,
              subscribersLost: row.subscribersLost, avgViewDurationSec: row.avgViewDurationSec,
              revenueUsd: row.revenueUsd?.toFixed(4) ?? null, revenueVnd: revenueVnd?.toFixed(2) ?? null,
              rpmVnd: rpmVnd?.toFixed(2) ?? null,
              source: row.revenueUsd === null ? "analytics_api_basic" : "analytics_api_v2",
            };
          });
          await db.insert(channelDailyMetrics).values(values).onConflictDoUpdate({
            target: [channelDailyMetrics.channelId, channelDailyMetrics.metricDate],
            set: {
              views: sql`excluded.views`, watchTimeMinutes: sql`excluded.watch_time_minutes`,
              subscribersGained: sql`excluded.subscribers_gained`, subscribersLost: sql`excluded.subscribers_lost`,
              avgViewDurationSec: sql`excluded.avg_view_duration_sec`,
              // Keep previously verified money when the monetary report is delayed.
              revenueUsd: sql`COALESCE(excluded.revenue_usd, CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' THEN ${channelDailyMetrics.revenueUsd} END)`,
              revenueVnd: sql`COALESCE(excluded.revenue_vnd, CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' THEN ${channelDailyMetrics.revenueVnd} END)`,
              rpmVnd: sql`COALESCE(excluded.rpm_vnd, CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' THEN 1000 * ${channelDailyMetrics.revenueVnd} / NULLIF(excluded.views, 0) END)`,
              source: sql`CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' THEN 'analytics_api_v2' ELSE excluded.source END`,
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

        analyticsOk = true;
        analyticsNote = `Đã đồng bộ Analytics (${dailyRows.length} ngày).`;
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
        analyticsNote = "Chưa cập nhật được Analytics." + (isExpired ? " Cần kết nối lại Google." : " Hệ thống sẽ thử lại ở lần đồng bộ tới.");
      }
    }

    if (conn?.status === "expired") analyticsNote = "Cần kết nối lại Google để cập nhật Analytics.";
    const ok = analyticsNote ? analyticsOk : publicOk;
    const message = [analyticsNote, publicNote].filter(Boolean).join(" ");
    await recomputeChannelRollup(channelId);

    if (logRow) {
      await db
        .update(syncLogs)
        .set({
          status: ok ? "success" : "error",
          message,
          finishedAt: new Date(),
        })
        .where(eq(syncLogs.id, logRow.id));
    }

    return { ok, message };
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

  // Backfill connected channels whose pre-upgrade history is still unverified.
  // After an attempt they rejoin the normal rotation for the next 24 hours.
  const needsBackfill = sql`EXISTS (
    SELECT 1 FROM channel_google_connections c
    WHERE c.channel_id = ${channels.id} AND c.status IN ('connected', 'expiring_soon', 'error')
  ) AND NOT EXISTS (
    SELECT 1 FROM channel_daily_metrics m WHERE m.channel_id = ${channels.id}
      AND m.source IN ('analytics_api_basic', 'analytics_api_v2')
  ) AND NOT EXISTS (
    SELECT 1 FROM sync_logs l WHERE l.channel_id = ${channels.id}
      AND l.started_at >= now() - interval '24 hours'
  )`;
  const candidates = await db
    .select({ id: channels.id })
    .from(channels)
    .orderBy(sql`(${needsBackfill}) DESC`, sql`COALESCE((SELECT max(started_at) FROM sync_logs WHERE channel_id = ${channels.id}), ${channels.lastSyncedAt}) ASC NULLS FIRST`, channels.id)
    .limit(batchSize);

  const results: { channelId: string; ok: boolean; message: string }[] = [];
  for (const c of candidates) {
    const res = await syncSingleChannel(c.id, {
      syncType: "cron_analytics",
      backfillDays: 35,
    });
    results.push({ channelId: c.id, ...res });
  }

  return { processed: results.length, results };
}

export async function syncChannelVideos(
  channelId: string,
  youtubeChannelId: string,
  uploadsPlaylistId: string | null
) {
  const db = getDb();
  const videos = await fetchLatestVideosForChannel(uploadsPlaylistId, youtubeChannelId, 50);
  if (!videos.length) return;
  await db.insert(channelVideos).values(videos.map(v => ({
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
  }))).onConflictDoUpdate({
    target: [channelVideos.channelId, channelVideos.youtubeVideoId],
    set: {
      title: sql`excluded.title`, thumbnailUrl: sql`excluded.thumbnail_url`,
      publishedAt: sql`excluded.published_at`, durationSec: sql`excluded.duration_sec`,
      viewCount: sql`excluded.view_count`, likeCount: sql`excluded.like_count`,
      commentCount: sql`excluded.comment_count`, syncedAt: sql`excluded.synced_at`,
    },
  });
  const keepRows = await db.select({ id: channelVideos.id }).from(channelVideos)
    .where(eq(channelVideos.channelId, channelId)).orderBy(desc(channelVideos.publishedAt)).limit(50);
  await db.delete(channelVideos).where(and(eq(channelVideos.channelId, channelId),
    notInArray(channelVideos.id, keepRows.map(r => r.id))));
}
