"use client";

import React, { useEffect, useState } from "react";
import { X, BarChart3, Eye, Banknote, Loader2 } from "lucide-react";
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
import { OVERVIEW_PRESETS } from "@/lib/constants";
import {
  formatCompactVi,
  formatExactNumber,
  formatShortDate,
  formatVnd,
} from "@/lib/utils";

interface OverviewChartModalProps {
  open: boolean;
  onClose: () => void;
  filterQueryString: string;
}

interface OverviewResponse {
  from: string;
  to: string;
  channelCount: number;
  showRevenue: boolean;
  totalViews: number | null;
  partial?: boolean;
  estimated?: boolean;
  totalRevenueVnd: number | null;
  series: { date: string; views: number; revenueVnd: number | null }[];
}

export function OverviewChartModal({
  open,
  onClose,
  filterQueryString,
}: OverviewChartModalProps) {
  const [preset, setPreset] = useState("28d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetchedKey, setFetchedKey] = useState("");

  const currentKey = `${open}|${preset}|${fromDate}|${toDate}|${filterQueryString}`;
  const waitingCustom = preset === "custom" && (!fromDate || !toDate);
  const loading = open && !waitingCustom && fetchedKey !== currentKey;

  useEffect(() => {
    if (!open) return;
    if (preset === "custom" && (!fromDate || !toDate)) return;

    const controller = new AbortController();
    const key = `${open}|${preset}|${fromDate}|${toDate}|${filterQueryString}`;
    const params = new URLSearchParams(filterQueryString);
    params.set("preset", preset);
    if (preset === "custom") {
      params.set("from", fromDate);
      params.set("to", toDate);
    }

    (async () => {
      try {
        const res = await fetch(`/api/analytics/overview?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as OverviewResponse;
        if (res.ok) { setData(json); setError(null); }
        else { setData(null); setError((json as unknown as { error?: string }).error ?? "Không tải được số liệu."); }
        setFetchedKey(key);
      } catch {
        if (!controller.signal.aborted) { setData(null); setError("Không kết nối được máy chủ."); setFetchedKey(key); }
      }
    })();

    return () => controller.abort();
  }, [open, preset, fromDate, toDate, filterQueryString]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Biểu đồ Kênh YouTube — Biểu đồ tổng quan
              </h2>
              <p className="text-xs text-slate-500">
                Tổng hợp theo bộ lọc hiện tại (
                <span className="font-medium text-slate-700 tabular-nums">
                  {data?.channelCount ?? "..."} kênh
                </span>
                )
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <p className="text-xs text-slate-500">Tổng các ngày/kênh đã có dữ liệu trong kỳ; — là chưa có dữ liệu. Ngày báo cáo theo YouTube (Pacific).
            {data?.partial && " Một số kênh chưa có đủ số liệu hoặc doanh thu."}
            {data?.estimated && " Có lượt xem ước tính từ chênh lệch bộ đếm công khai."}
          </p>
          {/* Date range selector */}
          <div className="flex flex-wrap items-center gap-2">
            {OVERVIEW_PRESETS.map((p) => (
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

            {preset === "custom" && (
              <div className="flex items-center gap-2 ml-auto">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500">Từ ngày:</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500">Đến ngày:</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          {loading ? (
            <div className="h-72 flex items-center justify-center text-slate-500 gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang tổng hợp số liệu...</span>
            </div>
          ) : data ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-medium">Tổng lượt xem</span>
                    <Eye className="h-4 w-4 text-blue-500" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {data.totalViews === null ? "—" : formatCompactVi(data.totalViews)}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Đã ghi nhận: {data.totalViews === null ? "Chưa có dữ liệu trong kỳ" : formatExactNumber(data.totalViews)} lượt xem
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-medium">Tổng doanh thu (VND)</span>
                    <Banknote className="h-4 w-4 text-emerald-500" />
                  </div>
                  {data.showRevenue ? (
                    <>
                      <p className="text-2xl font-bold text-emerald-700 tabular-nums">
                        {data.totalRevenueVnd === null ? "—" : formatVnd(data.totalRevenueVnd, true)}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        Đã ghi nhận: {data.totalRevenueVnd === null ? "Chưa có dữ liệu doanh thu" : formatVnd(data.totalRevenueVnd)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-slate-400 italic mt-2">
                      Tài khoản hiện tại không có quyền xem doanh thu
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-xs font-semibold text-slate-700 mb-3">
                    Biểu đồ Tổng lượt xem ({formatShortDate(data.from)} –{" "}
                    {formatShortDate(data.to)})
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(v) => formatShortDate(v)}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                        />
                        <YAxis
                          tickFormatter={(v) => formatCompactVi(Number(v))}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          width={55}
                        />
                        <Tooltip
                          formatter={(val) => [
                            formatExactNumber(Number(val)),
                            "Lượt xem",
                          ]}
                          labelFormatter={(l) => `Ngày ${l}`}
                        />
                        <Area
                          type="monotone"
                          dataKey="views"
                          stroke="#2563eb"
                          fill="#dbeafe"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {data.showRevenue && (
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h3 className="text-xs font-semibold text-slate-700 mb-3">
                      Biểu đồ Tổng doanh thu VND ({formatShortDate(data.from)} –{" "}
                      {formatShortDate(data.to)})
                    </h3>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.series}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="date"
                            tickFormatter={(v) => formatShortDate(v)}
                            tick={{ fontSize: 11, fill: "#64748b" }}
                          />
                          <YAxis
                            tickFormatter={(v) => formatCompactVi(Number(v))}
                            tick={{ fontSize: 11, fill: "#64748b" }}
                            width={60}
                          />
                          <Tooltip
                            formatter={(val) => [
                              formatVnd(Number(val)),
                              "Doanh thu",
                            ]}
                            labelFormatter={(l) => `Ngày ${l}`}
                          />
                          <Bar
                            dataKey="revenueVnd"
                            fill="#10b981"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
