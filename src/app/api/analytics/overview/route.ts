import { and, count, gte, inArray, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelDailyMetrics, channels } from "@/db/schema";
import { canUserViewRevenue, getCurrentUser } from "@/lib/auth";
import { parseFilterParams } from "@/app/api/channels/route";
import {
  buildChannelWhere,
  queryChannelsWithFacets,
} from "@/services/channel-queries";
import { dateRange, fillMetricDays, METRIC_SOURCES, sumKnown } from "@/lib/metrics";
import { getUsdToVndRate } from "@/services/exchange-rate";
import { buildDemoChannelAnalytics, DEMO_CHANNELS } from "@/services/demo-data";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const preset = searchParams.get("preset") ?? "28d";
  let range;
  try { range = dateRange(preset, searchParams.get("from"), searchParams.get("to")); }
  catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  const { from, to } = range;

  const filters = parseFilterParams(searchParams);
  const showRevenue = canUserViewRevenue(user);

  /* ------------------------------- Demo mode ------------------------------ */
  if (!isDatabaseConfigured()) {
    const { items, totalFiltered } = await queryChannelsWithFacets(
      user,
      { ...filters, page: 1, limit: 10000 },
      { maxLimit: 10000, includeLookups: false }
    );
    const ids = new Set(items.map((c) => c.id));
    const matched = DEMO_CHANNELS.filter((c) => ids.has(c.id));
    const days = Math.max(
      7,
      Math.min(
        365,
        Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400_000) + 1
      )
    );
    const byDate = new Map<string, { date: string; views: number; revenueVnd: number | null }>();
    for (const ch of matched) {
      const demo = buildDemoChannelAnalytics(ch, days);
      for (const row of demo.series) {
        if (row.metricDate < from || row.metricDate > to) continue;
        const prev = byDate.get(row.metricDate) ?? {
          date: row.metricDate,
          views: 0,
          revenueVnd: null,
        };
        prev.views += row.views;
        if (["connected", "expiring_soon"].includes(ch.googleConnectionStatus)) prev.revenueVnd = (prev.revenueVnd ?? 0) + row.revenueVnd;
        byDate.set(row.metricDate, prev);
      }
    }
    const series = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: r.date,
        views: r.views,
        revenueVnd: showRevenue ? r.revenueVnd : null,
      }));

    const totalViews = sumKnown(series.map(r => r.views));
    const totalRevenueVnd = sumKnown(series.map(r => r.revenueVnd));

    return NextResponse.json({
      from,
      to,
      channelCount: totalFiltered,
      showRevenue,
      totalViews,
      totalRevenueVnd: showRevenue ? totalRevenueVnd : null,
      series: fillMetricDays(series.map(r => ({ ...r, metricDate: r.date })), from, to).map(r => ({ ...r, date: r.metricDate })),
    });
  }

  /* -------------------------------- DB mode ------------------------------- */
  const db = getDb();
  const where = buildChannelWhere(user, filters);

  // Filtered channel set as a subquery: Postgres does the join, no ID list
  // round-trips through the server. Both queries run concurrently.
  const filteredIds = db.select({ id: channels.id }).from(channels).where(where);

  const [[{ channelCount }], rows, { rate }] = await Promise.all([
    db.select({ channelCount: count() }).from(channels).where(where),
    db
      .select({
        date: channelDailyMetrics.metricDate,
        views: sql<number>`COALESCE(SUM(${channelDailyMetrics.views}), 0)::bigint`,
        revenueUsd: showRevenue ? sql<string | null>`SUM(CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' THEN ${channelDailyMetrics.revenueUsd} END)` : sql<null>`NULL`,
        channelsWithData: sql<number>`count(*)::int`,
        revenueChannels: showRevenue ? sql<number>`count(CASE WHEN ${channelDailyMetrics.source} = 'analytics_api_v2' AND ${channelDailyMetrics.revenueUsd} IS NOT NULL THEN 1 END)::int` : sql<number>`0`,
        estimated: sql<boolean>`bool_or(${channelDailyMetrics.source} = 'public_snapshot_v2')`,
      })
      .from(channelDailyMetrics)
      .where(
        and(
          inArray(channelDailyMetrics.channelId, filteredIds),
          gte(channelDailyMetrics.metricDate, from),
          lte(channelDailyMetrics.metricDate, to),
          inArray(channelDailyMetrics.source, METRIC_SOURCES)
        )
      )
      .groupBy(channelDailyMetrics.metricDate)
      .orderBy(channelDailyMetrics.metricDate),
    getUsdToVndRate(),
  ]);

  const series = rows.map((r) => ({
    date: r.date,
    views: Number(r.views ?? 0),
    revenueVnd: showRevenue && r.revenueUsd !== null ? Number(r.revenueUsd) * rate : null,
    channelsWithData: r.channelsWithData, revenueChannels: r.revenueChannels, estimated: r.estimated,
  }));

  const totalViews = sumKnown(series.map(r => r.views));
  const totalRevenueVnd = sumKnown(series.map(r => r.revenueVnd));

  return NextResponse.json({
    from,
    to,
    channelCount: Number(channelCount ?? 0),
    partial: series.some(r => r.channelsWithData < channelCount || (showRevenue && r.revenueChannels < channelCount)),
    estimated: series.some(r => r.estimated),
    showRevenue,
    totalViews,
    totalRevenueVnd: showRevenue ? totalRevenueVnd : null,
    series: fillMetricDays(series.map(r => ({ ...r, metricDate: r.date })), from, to).map(r => ({ ...r, date: r.metricDate })),
  });
}
