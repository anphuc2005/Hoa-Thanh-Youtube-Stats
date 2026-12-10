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
import { buildDemoChannelAnalytics, DEMO_CHANNELS } from "@/services/demo-data";

function computeDateRange(preset: string, fromParam?: string | null, toParam?: string | null) {
  const now = new Date();
  const to = toParam || now.toISOString().slice(0, 10);
  let fromDate = new Date(now);

  switch (preset) {
    case "month":
      fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "quarter": {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      fromDate = new Date(now.getFullYear(), qMonth, 1);
      break;
    }
    case "year":
      fromDate = new Date(now.getFullYear(), 0, 1);
      break;
    case "custom":
      if (fromParam) {
        return { from: fromParam, to };
      }
      fromDate.setDate(now.getDate() - 28);
      break;
    case "28d":
    default:
      fromDate.setDate(now.getDate() - 28);
      break;
  }

  return { from: fromDate.toISOString().slice(0, 10), to };
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const preset = searchParams.get("preset") ?? "28d";
  const { from, to } = computeDateRange(
    preset,
    searchParams.get("from"),
    searchParams.get("to")
  );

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
    const byDate = new Map<string, { date: string; views: number; revenueVnd: number }>();
    for (const ch of matched) {
      const demo = buildDemoChannelAnalytics(ch, days);
      for (const row of demo.series) {
        if (row.metricDate < from || row.metricDate > to) continue;
        const prev = byDate.get(row.metricDate) ?? {
          date: row.metricDate,
          views: 0,
          revenueVnd: 0,
        };
        prev.views += row.views;
        prev.revenueVnd += row.revenueVnd;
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

    const totalViews = series.reduce((acc, r) => acc + r.views, 0);
    const totalRevenueVnd = series.reduce((acc, r) => acc + (r.revenueVnd ?? 0), 0);

    return NextResponse.json({
      from,
      to,
      channelCount: totalFiltered,
      showRevenue,
      totalViews,
      totalRevenueVnd: showRevenue ? totalRevenueVnd : null,
      series,
    });
  }

  /* -------------------------------- DB mode ------------------------------- */
  const db = getDb();
  const where = buildChannelWhere(user, filters);

  // Filtered channel set as a subquery: Postgres does the join, no ID list
  // round-trips through the server. Both queries run concurrently.
  const filteredIds = db.select({ id: channels.id }).from(channels).where(where);

  const [[{ channelCount }], rows] = await Promise.all([
    db.select({ channelCount: count() }).from(channels).where(where),
    db
      .select({
        date: channelDailyMetrics.metricDate,
        views: sql<number>`COALESCE(SUM(${channelDailyMetrics.views}), 0)::bigint`,
        revenueVnd: sql<number>`COALESCE(SUM(${channelDailyMetrics.revenueVnd}), 0)::numeric`,
      })
      .from(channelDailyMetrics)
      .where(
        and(
          inArray(channelDailyMetrics.channelId, filteredIds),
          gte(channelDailyMetrics.metricDate, from),
          lte(channelDailyMetrics.metricDate, to)
        )
      )
      .groupBy(channelDailyMetrics.metricDate)
      .orderBy(channelDailyMetrics.metricDate),
  ]);

  const series = rows.map((r) => ({
    date: r.date,
    views: Number(r.views ?? 0),
    revenueVnd: showRevenue ? Number(r.revenueVnd ?? 0) : null,
  }));

  const totalViews = series.reduce((acc, r) => acc + r.views, 0);
  const totalRevenueVnd = series.reduce((acc, r) => acc + (r.revenueVnd ?? 0), 0);

  return NextResponse.json({
    from,
    to,
    channelCount: Number(channelCount ?? 0),
    showRevenue,
    totalViews,
    totalRevenueVnd: showRevenue ? totalRevenueVnd : null,
    series,
  });
}
