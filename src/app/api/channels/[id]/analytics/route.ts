import { and, eq, gte, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  channelDailyMetrics,
  channelGoogleConnections,
  channels,
} from "@/db/schema";
import { canUserViewRevenue, canViewChannel, getCurrentUser } from "@/lib/auth";
import { buildDemoChannelAnalytics, DEMO_CHANNELS } from "@/services/demo-data";
import { getUsdToVndRate } from "@/services/exchange-rate";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const preset = searchParams.get("preset") ?? "28d";
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const now = new Date();
  const to = toParam || now.toISOString().slice(0, 10);
  const fromDate = new Date(now);
  if (preset === "90d") {
    fromDate.setDate(now.getDate() - 90);
  } else if (preset === "custom" && fromParam) {
    fromDate.setTime(new Date(fromParam).getTime());
  } else {
    fromDate.setDate(now.getDate() - 28);
  }
  const from = fromParam && preset === "custom" ? fromParam : fromDate.toISOString().slice(0, 10);

  const showRevenue = canUserViewRevenue(user);

  if (!isDatabaseConfigured()) {
    const ch = DEMO_CHANNELS.find((c) => c.id === id);
    if (!ch) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
    if (!canViewChannel(user, { managerId: ch.managerId, status: ch.status })) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const days = preset === "90d" ? 90 : 28;
    const demo = buildDemoChannelAnalytics(ch, days);
    const totalViews = demo.series.reduce((a, b) => a + b.views, 0);
    const totalWatchMinutes = demo.series.reduce((a, b) => a + b.watchTimeMinutes, 0);
    const totalSubsNet = demo.series.reduce((a, b) => a + b.subscribersNet, 0);
    const totalRevUsd = demo.series.reduce((a, b) => a + b.revenueUsd, 0);
    const totalRevVnd = demo.series.reduce((a, b) => a + b.revenueVnd, 0);
    const rpmVnd = totalViews > 0 ? Math.round((totalRevVnd / totalViews) * 1000) : 0;
    const avgDuration =
      demo.series.length > 0
        ? Math.round(
            demo.series.reduce((a, b) => a + b.avgViewDurationSec, 0) / demo.series.length
          )
        : 0;

    return NextResponse.json({
      from,
      to,
      showRevenue,
      isConnected:
        ch.googleConnectionStatus === "connected" ||
        ch.googleConnectionStatus === "expiring_soon",
      connectionStatus: ch.googleConnectionStatus,
      googleEmail: ch.googleEmail,
      refreshTokenExpiresAt: ch.refreshTokenExpiresAt,
      exchangeRate: demo.exchangeRate,
      kpis: {
        views: totalViews,
        watchTimeMinutes: totalWatchMinutes,
        subscribersTotal: ch.subscriberCount,
        subscribersNet: totalSubsNet,
        revenueVnd: showRevenue ? totalRevVnd : null,
        revenueUsd: showRevenue ? totalRevUsd : null,
        rpmVnd: showRevenue ? rpmVnd : null,
        avgViewDurationSec: avgDuration,
      },
      series: demo.series.map((s) => ({
        ...s,
        revenueVnd: showRevenue ? s.revenueVnd : null,
        revenueUsd: showRevenue ? s.revenueUsd : null,
        rpmVnd: showRevenue ? s.rpmVnd : null,
      })),
      revenue12Months: showRevenue ? demo.monthly12 : [],
    });
  }

  const db = getDb();
  const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1)
    .toISOString()
    .slice(0, 10);

  // Channel lookup, FX rate, period metrics and the 12-month revenue rollup are
  // independent -> fetch concurrently (1 round trip). Data is only returned
  // after the RBAC check below passes.
  const [[row], { rate }, periodRows, rows12m] = await Promise.all([
    db
      .select({ channel: channels, conn: channelGoogleConnections })
      .from(channels)
      .leftJoin(channelGoogleConnections, eq(channels.id, channelGoogleConnections.channelId))
      .where(eq(channels.id, id))
      .limit(1),
    getUsdToVndRate(),
    db
      .select()
      .from(channelDailyMetrics)
      .where(
        and(
          eq(channelDailyMetrics.channelId, id),
          gte(channelDailyMetrics.metricDate, from),
          lte(channelDailyMetrics.metricDate, to)
        )
      )
      .orderBy(channelDailyMetrics.metricDate),
    showRevenue
      ? db
          .select({
            month: sql<string>`to_char(${channelDailyMetrics.metricDate}, 'YYYY-MM')`,
            revenueUsd: sql<string>`COALESCE(SUM(${channelDailyMetrics.revenueUsd}), 0)`,
          })
          .from(channelDailyMetrics)
          .where(
            and(
              eq(channelDailyMetrics.channelId, id),
              gte(channelDailyMetrics.metricDate, twelveMonthsAgo)
            )
          )
          .groupBy(sql`1`)
      : Promise.resolve([] as { month: string; revenueUsd: string }[]),
  ]);

  const channel = row?.channel;
  if (!channel) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }
  if (!canViewChannel(user, { managerId: channel.managerId, status: channel.status })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const conn = row.conn;
  const isConnected =
    conn?.status === "connected" || conn?.status === "expiring_soon";

  const monthlyMap = new Map<string, { month: string; revenueUsd: number; revenueVnd: number }>();
  for (let m = 11; m >= 0; m--) {
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    monthlyMap.set(key, { month: label, revenueUsd: 0, revenueVnd: 0 });
  }

  for (const r of rows12m) {
    const bucket = monthlyMap.get(r.month);
    if (bucket) {
      const usd = Number(r.revenueUsd ?? 0);
      bucket.revenueUsd += usd;
      bucket.revenueVnd += usd * rate;
    }
  }

  const totalViews = periodRows.reduce((a, b) => a + Number(b.views ?? 0), 0);
  const totalWatchMinutes = periodRows.reduce(
    (a, b) => a + Number(b.watchTimeMinutes ?? 0),
    0
  );
  const totalSubsNet = periodRows.reduce(
    (a, b) => a + Number(b.subscribersGained ?? 0) - Number(b.subscribersLost ?? 0),
    0
  );
  const totalRevUsd = periodRows.reduce((a, b) => a + Number(b.revenueUsd ?? 0), 0);
  const totalRevVnd = totalRevUsd * rate;
  const rpmVnd = totalViews > 0 ? (totalRevVnd / totalViews) * 1000 : 0;
  const nonZeroDur = periodRows.filter((r) => Number(r.avgViewDurationSec ?? 0) > 0);
  const avgDuration =
    nonZeroDur.length > 0
      ? Math.round(
          nonZeroDur.reduce((a, b) => a + Number(b.avgViewDurationSec ?? 0), 0) /
            nonZeroDur.length
        )
      : 0;

  return NextResponse.json({
    from,
    to,
    showRevenue,
    isConnected,
    connectionStatus: conn?.status ?? "disconnected",
    googleEmail: conn?.googleEmail ?? null,
    refreshTokenExpiresAt: conn?.refreshTokenExpiresAt?.toISOString() ?? null,
    exchangeRate: rate,
    kpis: {
      views: isConnected ? totalViews : 0,
      watchTimeMinutes: isConnected ? totalWatchMinutes : 0,
      subscribersTotal: Number(channel.subscriberCount ?? 0),
      subscribersNet: isConnected ? totalSubsNet : 0,
      revenueVnd: showRevenue ? (isConnected ? totalRevVnd : 0) : null,
      revenueUsd: showRevenue ? (isConnected ? totalRevUsd : 0) : null,
      rpmVnd: showRevenue ? (isConnected ? rpmVnd : null) : null,
      avgViewDurationSec: isConnected ? avgDuration : 0,
    },
    series: periodRows.map((r) => {
      const revUsd = Number(r.revenueUsd ?? 0);
      const revVnd = revUsd * rate;
      return {
        metricDate: r.metricDate,
        views: Number(r.views ?? 0),
        watchTimeMinutes: Number(r.watchTimeMinutes ?? 0),
        subscribersNet: Number(r.subscribersGained ?? 0) - Number(r.subscribersLost ?? 0),
        revenueUsd: showRevenue ? revUsd : null,
        revenueVnd: showRevenue ? revVnd : null,
        rpmVnd: showRevenue ? (Number(r.views) > 0 ? (revVnd / Number(r.views)) * 1000 : 0) : null,
        avgViewDurationSec: Number(r.avgViewDurationSec ?? 0),
      };
    }),
    revenue12Months: showRevenue ? Array.from(monthlyMap.values()) : [],
  });
}
