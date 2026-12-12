import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { channels, channelPublicSnapshots, channelDailyMetrics } from "@/db/schema";
import { publicDelta, reportingDate, shiftDate } from "@/lib/metrics";
import type { ResolvedYouTubeChannel } from "./youtube-data";

export async function savePublicStats(channelId: string, data: ResolvedYouTubeChannel, observedAt: Date) {
  const day = reportingDate(observedAt);
  const subscribers = data.subscriberCountHidden ? null : data.subscriberCount;
  await getDb().transaction(async tx => {
    // Serialize updates per channel; an older fetch must never replace newer counters.
    const [channel] = await tx.select().from(channels).where(eq(channels.id, channelId)).for("update");
    if (!channel || (channel.publicStatsUpdatedAt && channel.publicStatsUpdatedAt >= observedAt)) return;
    const [previous] = await tx.select().from(channelPublicSnapshots).where(and(
      eq(channelPublicSnapshots.channelId, channelId), eq(channelPublicSnapshots.metricDate, shiftDate(day, -1))
    ));
    const [snapshot] = await tx.insert(channelPublicSnapshots).values({
      channelId, metricDate: day, firstObservedAt: observedAt, observedAt,
      firstTotalViews: data.totalViews, totalViews: data.totalViews,
      firstSubscribers: subscribers, subscribers,
    }).onConflictDoUpdate({
      target: [channelPublicSnapshots.channelId, channelPublicSnapshots.metricDate],
      set: { observedAt, totalViews: data.totalViews, subscribers },
    }).returning();
    const ownBaseline = { totalViews: snapshot.firstTotalViews, subscribers: snapshot.firstSubscribers, observedAt: snapshot.firstObservedAt };
    const current = { totalViews: data.totalViews, subscribers, observedAt };
    const delta = (previous ? publicDelta(previous, current) : null) ?? publicDelta(ownBaseline, current);
    if (delta) {
      const values = {
        views: delta.views,
        subscribersGained: delta.subscribersNet === null ? null : Math.max(0, delta.subscribersNet),
        subscribersLost: delta.subscribersNet === null ? null : Math.max(0, -delta.subscribersNet),
        source: "public_snapshot_v2", watchTimeMinutes: null, avgViewDurationSec: null,
        revenueUsd: null, revenueVnd: null, rpmVnd: null,
      };
      await tx.insert(channelDailyMetrics).values({ channelId, metricDate: day, ...values })
        .onConflictDoUpdate({ target: [channelDailyMetrics.channelId, channelDailyMetrics.metricDate], set: values,
          setWhere: sql`${channelDailyMetrics.source} NOT IN ('analytics_api_v2', 'analytics_api_basic')` });
    } else {
      // A corrected/decreasing public counter invalidates this day's estimate.
      await tx.delete(channelDailyMetrics).where(and(eq(channelDailyMetrics.channelId, channelId),
        eq(channelDailyMetrics.metricDate, day), eq(channelDailyMetrics.source, "public_snapshot_v2")));
    }
    await tx.update(channels).set({ title: data.title, avatarUrl: data.avatarUrl, customUrl: data.customUrl,
      subscriberCount: data.subscriberCount, subscriberCountHidden: data.subscriberCountHidden,
      totalViews: data.totalViews, videoCount: data.videoCount, publicStatsUpdatedAt: observedAt, updatedAt: new Date(),
    }).where(eq(channels.id, channelId));
  });
}
