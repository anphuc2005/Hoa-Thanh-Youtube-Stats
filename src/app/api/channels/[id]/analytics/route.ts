import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelDailyMetrics, channelGoogleConnections, channels } from "@/db/schema";
import { canUserViewRevenue, canViewChannel, getCurrentUser } from "@/lib/auth";
import { dateRange, fillMetricDays, METRIC_SOURCES, reportingDate, summarizeMetrics } from "@/lib/metrics";
import { buildDemoChannelAnalytics, DEMO_CHANNELS } from "@/services/demo-data";
import { getUsdToVndRate } from "@/services/exchange-rate";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  let range;
  try {
    range = dateRange(searchParams.get("preset") ?? "28d", searchParams.get("from"), searchParams.get("to"));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
  const { from, to } = range;
  const showRevenue = canUserViewRevenue(user);

  if (!isDatabaseConfigured()) {
    const ch = DEMO_CHANNELS.find(c => c.id === id);
    if (!ch) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
    if (!canViewChannel(user, ch)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const demo = buildDemoChannelAnalytics(ch, 367);
    const isConnected = ["connected", "expiring_soon"].includes(ch.googleConnectionStatus);
    const rows = demo.series.filter(r => r.metricDate >= from && r.metricDate <= to).map(r => ({
      ...r, source: isConnected ? "analytics_api_v2" : "public_snapshot_v2",
      subscribersGained: Math.max(0, r.subscribersNet), subscribersLost: Math.max(0, -r.subscribersNet),
    }));
    const summary = summarizeMetrics(rows, showRevenue, demo.exchangeRate);
    return NextResponse.json({ ...range, ...summary, series: fillMetricDays(summary.series, from, to), showRevenue, isConnected,
      connectionStatus: ch.googleConnectionStatus, googleEmail: ch.googleEmail,
      refreshTokenExpiresAt: ch.refreshTokenExpiresAt, exchangeRate: demo.exchangeRate,
      publicStats: { totalViews: ch.totalViews, subscribers: ch.subscriberCount, videoCount: ch.videoCount, updatedAt: null },
      kpis: { ...summary.kpis, subscribersTotal: ch.subscriberCount },
      revenue12Months: showRevenue && isConnected ? demo.monthly12 : [],
    });
  }

  const db = getDb();
  const [row] = await db.select({ channel: channels, conn: channelGoogleConnections }).from(channels)
    .leftJoin(channelGoogleConnections, eq(channels.id, channelGoogleConnections.channelId))
    .where(eq(channels.id, id)).limit(1);
  if (!row) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  if (!canViewChannel(user, row.channel)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const today = reportingDate();
  const monthStart = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  monthStart.setUTCMonth(monthStart.getUTCMonth() - 11);
  const [{ rate }, periodRows, monthlyRows] = await Promise.all([
    getUsdToVndRate(),
    db.select().from(channelDailyMetrics).where(and(eq(channelDailyMetrics.channelId, id),
      gte(channelDailyMetrics.metricDate, from), lte(channelDailyMetrics.metricDate, to),
      inArray(channelDailyMetrics.source, METRIC_SOURCES))).orderBy(channelDailyMetrics.metricDate),
    showRevenue ? db.select({ month: sql<string>`to_char(${channelDailyMetrics.metricDate}, 'YYYY-MM')`,
      revenueUsd: sql<string>`SUM(${channelDailyMetrics.revenueUsd})`,
      days: sql<number>`count(${channelDailyMetrics.revenueUsd})::int`,
    }).from(channelDailyMetrics).where(and(eq(channelDailyMetrics.channelId, id),
      eq(channelDailyMetrics.source, "analytics_api_v2"),
      gte(channelDailyMetrics.metricDate, monthStart.toISOString().slice(0, 10)),
      lte(channelDailyMetrics.metricDate, today))).groupBy(sql`1`).orderBy(sql`1`)
      : Promise.resolve([] as { month: string; revenueUsd: string; days: number }[]),
  ]);
  const summary = summarizeMetrics(periodRows, showRevenue, rate);
  const { channel, conn } = row;
  return NextResponse.json({ ...range, ...summary, series: fillMetricDays(summary.series, from, to), showRevenue,
    isConnected: conn?.status === "connected" || conn?.status === "expiring_soon",
    connectionStatus: conn?.status ?? "disconnected", googleEmail: conn?.googleEmail ?? null,
    refreshTokenExpiresAt: conn?.refreshTokenExpiresAt?.toISOString() ?? null, exchangeRate: rate,
    publicStats: { totalViews: Number(channel.totalViews), subscribers: channel.subscriberCountHidden ? null : Number(channel.subscriberCount),
      videoCount: channel.videoCount, updatedAt: channel.publicStatsUpdatedAt?.toISOString() ?? null },
    kpis: { ...summary.kpis, subscribersTotal: channel.subscriberCountHidden ? null : Number(channel.subscriberCount) },
    revenue12Months: monthlyRows.filter(r => r.days > 0).map(r => ({ month: r.month,
      revenueUsd: Number(r.revenueUsd), revenueVnd: Number(r.revenueUsd) * rate, days: r.days })),
  });
}
