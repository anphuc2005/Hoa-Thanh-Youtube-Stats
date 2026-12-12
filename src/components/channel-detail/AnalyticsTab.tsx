"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Link2,
  Unlink,
  Eye,
  Clock,
  Users,
  Banknote,
  TrendingUp,
  Timer,
  Loader2,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ANALYTICS_PRESETS } from "@/lib/constants";
import {
  formatAvgDurationMinutes,
  formatCompactVi,
  formatExactNumber,
  formatMinutesToHours,
  formatShortDate,
  formatUsd,
  formatVnd,
} from "@/lib/utils";

interface AnalyticsTabProps {
  channelId: string;
  canManageOAuth: boolean;
  /** Bump to force a re-fetch (e.g. after "Cập nhật" / disconnect). */
  refreshKey?: number;
  onRefreshParent: () => void;
}

type MetricKey = "views" | "watchTimeMinutes" | "subscribersNet" | "revenueVnd";

interface AnalyticsResponse {
  from: string;
  to: string;
  showRevenue: boolean;
  coverageDays: number;
  analyticsDays: number;
  revenueDays: number;
  estimated: boolean;
  publicStats: { totalViews: number; subscribers: number | null; videoCount: number; updatedAt: string | null };
  isConnected: boolean;
  connectionStatus: string;
  googleEmail: string | null;
  refreshTokenExpiresAt: string | null;
  exchangeRate: number;
  kpis: {
    views: number | null;
    watchTimeMinutes: number | null;
    subscribersTotal: number | null;
    subscribersNet: number | null;
    revenueVnd: number | null;
    revenueUsd: number | null;
    rpmVnd: number | null;
    avgViewDurationSec: number | null;
  };
  series: {
    metricDate: string;
    views: number | null;
    watchTimeMinutes: number | null;
    subscribersNet: number | null;
    revenueVnd: number | null;
    revenueUsd: number | null;
  }[];
  revenue12Months: {
    month: string;
    revenueUsd: number;
    revenueVnd: number;
  }[];
}

export function AnalyticsTab({
  channelId,
  canManageOAuth,
  refreshKey = 0,
  onRefreshParent,
}: AnalyticsTabProps) {
  const [preset, setPreset] = useState("28d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>("views");
  const [currency12m, setCurrency12m] = useState<"VND" | "USD">("VND");
  const [disconnecting, setDisconnecting] = useState(false);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetchedKey, setFetchedKey] = useState("");
  const [nowMs] = useState(() => Date.now());

  const currentKey = `${channelId}|${preset}|${fromDate}|${toDate}|${refreshKey}`;
  const waitingCustom = preset === "custom" && (!fromDate || !toDate);
  const loading = !waitingCustom && fetchedKey !== currentKey;

  const googleStatus = data?.connectionStatus ?? "disconnected";
  const googleEmail = data?.googleEmail ?? null;
  const refreshTokenExpiresAt = data?.refreshTokenExpiresAt ?? null;

  useEffect(() => {
    if (preset === "custom" && (!fromDate || !toDate)) return;
    const controller = new AbortController();
    const key = `${channelId}|${preset}|${fromDate}|${toDate}|${refreshKey}`;
    const params = new URLSearchParams({ preset });
    if (preset === "custom") {
      params.set("from", fromDate);
      params.set("to", toDate);
    }

    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/analytics?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as AnalyticsResponse;
        if (res.ok) { setData(json); setError(null); }
        else { setData(null); setError((json as unknown as { error?: string }).error ?? "Không tải được số liệu."); }
        setFetchedKey(key);
      } catch {
        if (!controller.signal.aborted) { setData(null); setError("Không kết nối được máy chủ."); setFetchedKey(key); }
      }
    })();

    return () => controller.abort();
  }, [channelId, preset, fromDate, toDate, refreshKey]);

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await fetch("/api/oauth/google/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId }),
      });
      onRefreshParent();
    } finally {
      setDisconnecting(false);
    }
  };

  const daysRemaining = refreshTokenExpiresAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(refreshTokenExpiresAt).getTime() - nowMs) / 86400_000
        )
      )
    : null;

  const metricConfig: Record<
    MetricKey,
    { label: string; color: string; fill: string; formatter: (v: number) => string }
  > = {
    views: {
      label: "Lượt xem",
      color: "#2563eb",
      fill: "#dbeafe",
      formatter: (v) => formatExactNumber(v),
    },
    watchTimeMinutes: {
      label: "Giờ xem",
      color: "#7c3aed",
      fill: "#ede9fe",
      formatter: (v) => `${(v / 60).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} giờ`,
    },
    subscribersNet: {
      label: "Người đăng ký tăng",
      color: "#0284c7",
      fill: "#e0f2fe",
      formatter: (v) => formatExactNumber(v),
    },
    revenueVnd: {
      label: "Doanh thu ước tính",
      color: "#059669",
      fill: "#d1fae5",
      formatter: (v) => formatVnd(v),
    },
  };

  const total12m =
    data?.revenue12Months.reduce(
      (acc, r) => acc + (currency12m === "VND" ? r.revenueVnd : r.revenueUsd),
      0
    ) ?? 0;

  return (
    <div className="space-y-5">
      {/* Google Connection Status Banner (hidden until real status is known,
          to avoid flashing "chưa kết nối" before data arrives) */}
      {!data ? (
        <div className="h-[74px] rounded-xl border border-slate-200 bg-slate-100/70 animate-pulse" />
      ) : (
      <div
        className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
          googleStatus === "connected"
            ? "bg-emerald-50/60 border-emerald-200"
            : googleStatus === "expiring_soon" || googleStatus === "expired"
            ? "bg-amber-50 border-amber-200"
            : "bg-slate-50 border-slate-200"
        }`}
      >
        <div className="space-y-0.5 text-xs">
          {googleStatus === "connected" || googleStatus === "expiring_soon" ? (
            <>
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Đã kết nối Google Analytics: {googleEmail}</span>
                {daysRemaining !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      daysRemaining <= 2
                        ? "bg-amber-100 text-amber-800"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    Token Testing còn {daysRemaining} ngày
                  </span>
                )}
              </div>
              <p className="text-slate-600">
                Đồng bộ tự động lượt xem, giờ xem và doanh thu theo ngày từ tài khoản Google sở hữu kênh.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>
                  {googleStatus === "expired"
                    ? "Kết nối Google đã hết hạn"
                    : googleStatus === "error" ? "Lần đồng bộ Analytics gần nhất gặp lỗi" : "Kênh chưa kết nối Google"}
                </span>
              </div>
              <p className="text-slate-600">
                {googleStatus === "error" ? "Hệ thống sẽ thử lại. Các ngày đã đồng bộ vẫn có trong báo cáo." : canManageOAuth
                  ? "Tổng view, sub và video công khai vẫn được cập nhật. Kết nối đúng tài khoản sở hữu kênh để bổ sung giờ xem và doanh thu."
                  : "Tổng view, sub và video công khai vẫn được cập nhật. Liên hệ Admin nếu cần kết nối Analytics riêng tư."}
              </p>
            </>
          )}
        </div>

        {canManageOAuth && (
          <div className="flex items-center gap-2">
            {(googleStatus === "disconnected" ||
              googleStatus === "expired" ||
              googleStatus === "error" ||
              googleStatus === "expiring_soon") && (
              <a
                href={`/api/oauth/google/connect?channelId=${channelId}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>
                  {googleStatus === "disconnected"
                    ? "Kết nối Google"
                    : "Kết nối lại Google"}
                </span>
              </a>
            )}
            {(googleStatus === "connected" ||
              googleStatus === "expiring_soon" ||
              googleStatus === "expired") && (
              <button
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>{disconnecting ? "Đang ngắt..." : "Ngắt kết nối"}</span>
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {data && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
            <span>Số liệu công khai · Tổng tích lũy của kênh</span>
            <span>{data.publicStats.updatedAt ? `Cập nhật: ${new Date(data.publicStats.updatedAt).toLocaleString("vi-VN")}` : "Chưa ghi nhận thời điểm cập nhật"}</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><p className="text-xs text-slate-500">Tổng lượt xem</p><p className="text-xl font-bold">{formatCompactVi(data.publicStats.totalViews)}</p></div>
            <div><p className="text-xs text-slate-500">Người đăng ký (YouTube làm tròn)</p><p className="text-xl font-bold">{data.publicStats.subscribers === null ? "Không công khai" : formatCompactVi(data.publicStats.subscribers)}</p></div>
            <div><p className="text-xs text-slate-500">Video công khai</p><p className="text-xl font-bold">{formatExactNumber(data.publicStats.videoCount)}</p></div>
          </div>
        </div>
      )}
      {/* Period selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {ANALYTICS_PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPreset(p.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                preset === p.value
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1"
            />
            <span>→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-1"
            />
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="h-64 flex items-center justify-center text-slate-500 gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Đang tải số liệu...</span>
        </div>
      ) : data ? (
        <div
          className={`space-y-5 transition-opacity duration-150 ${
            loading ? "opacity-60" : "opacity-100"
          }`}
        >
          <p className="text-xs text-slate-500">
            {data.coverageDays ? `Có số liệu ${data.coverageDays} ngày trong khoảng đã chọn (${data.from} → ${data.to}).` : "Chưa có lịch sử trong khoảng này. Số liệu tăng trưởng sẽ xuất hiện sau các lần cập nhật tiếp theo."}
            {data.estimated && " Có số ước tính từ chênh lệch bộ đếm công khai; ngày đầu có thể chưa đủ ngày. Sub tăng/giảm có sai số do làm tròn."}
            {data.analyticsDays > 0 && ` Analytics: ${data.analyticsDays} ngày.`}
            {data.showRevenue && data.revenueDays > 0 && ` Doanh thu: ${data.revenueDays} ngày có dữ liệu.`}
            {" Ngày báo cáo theo múi giờ YouTube (Pacific). Dữ liệu có thể trễ; — là chưa có dữ liệu."}
          </p>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* 1. Views */}
            <button
              type="button"
              onClick={() => setSelectedMetric("views")}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                selectedMetric === "views"
                  ? "border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Lượt xem trong kỳ</span>
                <Eye className="h-3.5 w-3.5 text-blue-500" />
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {data.kpis.views === null ? "—" : formatCompactVi(data.kpis.views)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums truncate">
                {data.kpis.views === null ? "Chưa có lịch sử" : formatExactNumber(data.kpis.views)}
              </p>
            </button>

            {/* 2. Watch time */}
            <button
              type="button"
              onClick={() => setSelectedMetric("watchTimeMinutes")}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                selectedMetric === "watchTimeMinutes"
                  ? "border-violet-500 ring-2 ring-violet-500/20 bg-violet-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Giờ xem</span>
                <Clock className="h-3.5 w-3.5 text-violet-500" />
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {data.kpis.watchTimeMinutes === null ? "—" : formatMinutesToHours(data.kpis.watchTimeMinutes).compact}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums truncate">
                {data.kpis.watchTimeMinutes === null ? "Cần dữ liệu Analytics" : formatMinutesToHours(data.kpis.watchTimeMinutes).exact}
              </p>
            </button>

            {/* 3. Subscribers */}
            <button
              type="button"
              onClick={() => setSelectedMetric("subscribersNet")}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                selectedMetric === "subscribersNet"
                  ? "border-sky-500 ring-2 ring-sky-500/20 bg-sky-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Sub tăng/giảm trong kỳ</span>
                <Users className="h-3.5 w-3.5 text-sky-500" />
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {data.kpis.subscribersNet === null ? "—" : `${data.kpis.subscribersNet > 0 ? "+" : ""}${formatCompactVi(data.kpis.subscribersNet)}`}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums truncate">
                Tổng: {data.kpis.subscribersTotal === null ? "Không công khai" : formatCompactVi(data.kpis.subscribersTotal)} sub
              </p>
            </button>

            {/* 4. Estimated Revenue */}
            <button
              type="button"
              disabled={!data.showRevenue}
              onClick={() => data.showRevenue && setSelectedMetric("revenueVnd")}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                selectedMetric === "revenueVnd"
                  ? "border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              } disabled:opacity-60`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Doanh thu ước tính</span>
                <Banknote className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              {data.showRevenue ? (
                <>
                  <p className="text-lg font-bold text-emerald-700 tabular-nums truncate">
                    {data.kpis.revenueVnd === null ? "—" : formatVnd(data.kpis.revenueVnd, true)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums truncate">
                    {data.kpis.revenueUsd === null ? "Chưa có dữ liệu doanh thu" : formatUsd(data.kpis.revenueUsd)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400 italic mt-1">Bạn không có quyền xem doanh thu</p>
              )}
            </button>

            {/* 5. RPM */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>RPM trung bình</span>
                <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {data.showRevenue && data.kpis.rpmVnd !== null
                  ? formatVnd(data.kpis.rpmVnd)
                  : "—"}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Tỷ giá: {formatExactNumber(data.exchangeRate)} ₫/$
              </p>
            </div>

            {/* 6. Avg view duration */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Thời lượng xem TB</span>
                <Timer className="h-3.5 w-3.5 text-slate-500" />
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {data.kpis.avgViewDurationSec !== null
                  ? formatAvgDurationMinutes(data.kpis.avgViewDurationSec)
                  : "—"}
              </p>
              <p className="text-[11px] text-slate-500">Trung bình lượt xem</p>
            </div>
          </div>

          {/* Interactive Metric Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-800">
                Biểu đồ theo ngày: {metricConfig[selectedMetric].label}
              </h3>
              <span className="text-[11px] text-slate-500">
                Bấm vào 4 thẻ KPI ở trên để chuyển đổi chỉ số
              </span>
            </div>
            {data.series.every(r => r[selectedMetric] === null) && <p className="text-sm text-slate-500">Chưa có dữ liệu cho chỉ số này.</p>}
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="metricDate"
                    tickFormatter={(v) => formatShortDate(v)}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    tickFormatter={(v) =>
                      selectedMetric === "watchTimeMinutes"
                        ? `${Math.round(Number(v) / 60)}`
                        : formatCompactVi(Number(v))
                    }
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    width={58}
                  />
                  <Tooltip
                    formatter={(val) => [
                      metricConfig[selectedMetric].formatter(Number(val)),
                      metricConfig[selectedMetric].label,
                    ]}
                    labelFormatter={(l) => `Ngày ${l}`}
                  />
                  <Area
                    type="monotone"
                    dataKey={selectedMetric}
                    stroke={metricConfig[selectedMetric].color}
                    fill={metricConfig[selectedMetric].fill}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Independent 12-Month Revenue Section */}
          {data.showRevenue && data.revenue12Months.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Doanh thu 12 tháng gần nhất
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tổng các ngày đã có dữ liệu:{" "}
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {currency12m === "VND"
                        ? formatVnd(total12m)
                        : formatUsd(total12m)}
                    </span>
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  {(["VND", "USD"] as const).map((cur) => (
                    <button
                      key={cur}
                      onClick={() => setCurrency12m(cur)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                        currency12m === cur
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenue12Months}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <YAxis
                      tickFormatter={(v) =>
                        currency12m === "VND"
                          ? formatCompactVi(Number(v))
                          : `$${Number(v)}`
                      }
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      width={60}
                    />
                    <Tooltip
                      formatter={(val) => [
                        currency12m === "VND"
                          ? formatVnd(Number(val))
                          : formatUsd(Number(val)),
                        "Doanh thu",
                      ]}
                    />
                    <Bar
                      dataKey={currency12m === "VND" ? "revenueVnd" : "revenueUsd"}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
