// Analytics days use YouTube's Pacific reporting timezone, including DST.
export function reportingDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function shiftDate(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dateRange(preset: string, from?: string | null, to?: string | null, today = reportingDate()) {
  if (preset === "custom") {
    const valid = (s?: string | null): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
    if (!valid(from) || !valid(to) || from > to || to > today || Date.parse(to) - Date.parse(from) > 366 * 86400000) {
      throw new Error("Chọn khoảng ngày hợp lệ, tối đa 367 ngày và không vượt quá hôm nay.");
    }
    return { from, to };
  }
  const [year, month] = today.split("-");
  const start = preset === "month" ? `${year}-${month}-01`
    : preset === "quarter" ? `${year}-${String(Math.floor((Number(month) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`
    : preset === "year" ? `${year}-01-01` : shiftDate(today, preset === "90d" ? -89 : -27);
  return { from: start, to: today };
}

export const METRIC_SOURCES = ["analytics_api_v2", "analytics_api_basic", "public_snapshot_v2"];
export const isAnalytics = (source: string) => source === "analytics_api_v2" || source === "analytics_api_basic";

export interface MetricRow {
  metricDate: string;
  source: string;
  views: number;
  watchTimeMinutes: number | null;
  subscribersGained: number | null;
  subscribersLost: number | null;
  revenueUsd: string | number | null;
  avgViewDurationSec: number | null;
}

export function metricSeries(rows: MetricRow[], showRevenue: boolean, rate: number) {
  return rows.filter(r => METRIC_SOURCES.includes(r.source)).map(r => {
    const revenueUsd = showRevenue && r.source === "analytics_api_v2" && r.revenueUsd !== null ? Number(r.revenueUsd) : null;
    const revenueVnd = revenueUsd === null ? null : revenueUsd * rate;
    return {
      metricDate: r.metricDate, views: Number(r.views), estimated: !isAnalytics(r.source),
      watchTimeMinutes: isAnalytics(r.source) ? r.watchTimeMinutes : null,
      subscribersNet: r.subscribersGained === null || r.subscribersLost === null ? null : r.subscribersGained - r.subscribersLost,
      revenueUsd, revenueVnd,
      rpmVnd: revenueVnd !== null && r.views > 0 ? revenueVnd / r.views * 1000 : null,
      avgViewDurationSec: isAnalytics(r.source) ? r.avgViewDurationSec : null,
    };
  });
}

export function sumKnown(values: (number | null)[]): number | null {
  const known = values.filter((n): n is number => n !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

export function summarizeMetrics(rows: MetricRow[], showRevenue: boolean, rate: number) {
  const series = metricSeries(rows, showRevenue, rate);
  const money = series.filter(r => r.revenueVnd !== null);
  const revenueVnd = sumKnown(money.map(r => r.revenueVnd));
  const revenueViews = money.reduce((sum, r) => sum + r.views, 0);
  const durations = series.filter(r => r.avgViewDurationSec !== null && r.views > 0);
  const durationViews = durations.reduce((sum, r) => sum + r.views, 0);
  return {
    series,
    coverageDays: series.length,
    estimated: series.some(r => r.estimated),
    analyticsDays: series.filter(r => !r.estimated).length,
    revenueDays: money.length,
    kpis: {
      views: sumKnown(series.map(r => r.views)),
      watchTimeMinutes: sumKnown(series.map(r => r.watchTimeMinutes)),
      subscribersNet: sumKnown(series.map(r => r.subscribersNet)),
      revenueUsd: sumKnown(money.map(r => r.revenueUsd)), revenueVnd,
      rpmVnd: revenueVnd !== null && revenueViews > 0 ? revenueVnd / revenueViews * 1000 : null,
      avgViewDurationSec: durationViews ? Math.round(durations.reduce((sum, r) => sum + r.avgViewDurationSec! * r.views, 0) / durationViews) : null,
    },
  };
}

export function publicDelta(baseline: { totalViews: number; subscribers: number | null; observedAt: Date }, current: { totalViews: number; subscribers: number | null; observedAt: Date }) {
  const elapsed = current.observedAt.getTime() - baseline.observedAt.getTime();
  // Never attribute a multi-day gap or a counter correction to one day.
  if (elapsed <= 0 || elapsed > 36 * 3600000 || current.totalViews < baseline.totalViews) return null;
  return {
    views: current.totalViews - baseline.totalViews,
    subscribersNet: baseline.subscribers === null || current.subscribers === null ? null : current.subscribers - baseline.subscribers,
  };
}

export function fillMetricDays<T extends { metricDate: string }>(rows: T[], from: string, to: string) {
  const byDate = new Map(rows.map(row => [row.metricDate, row]));
  const series = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    series.push(byDate.get(date) ?? { metricDate: date, views: null, watchTimeMinutes: null,
      subscribersNet: null, revenueUsd: null, revenueVnd: null, rpmVnd: null, avgViewDurationSec: null });
  }
  return series;
}
