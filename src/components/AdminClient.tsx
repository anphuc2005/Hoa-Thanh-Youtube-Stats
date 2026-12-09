"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  RefreshCw,
  DollarSign,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { formatExactNumber } from "@/lib/utils";

interface AdminPayload {
  users: {
    id: string;
    email: string;
    fullName: string;
    role: "admin" | "manager" | "viewer";
    canViewRevenue: boolean;
  }[];
  exchangeRate: { rate: number; source: string; rateDate: string };
  override: { enabled: boolean; rate: number };
  syncLogs: {
    id: string;
    channelTitle: string | null;
    syncType: string;
    status: string;
    message: string | null;
    startedAt: string;
  }[];
}

export function AdminClient() {
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [fxEnabled, setFxEnabled] = useState(false);
  const [fxRate, setFxRate] = useState(25450);
  const [savingFx, setSavingFx] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [cronMsg, setCronMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/settings");
        const j = (await res.json()) as AdminPayload;
        if (!cancelled) {
          setData(j);
          setFxEnabled(j.override.enabled);
          setFxRate(j.override.rate);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const handleUpdateUser = async (
    userId: string,
    role: "admin" | "manager" | "viewer",
    canViewRevenue: boolean
  ) => {
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "user_role", userId, role, canViewRevenue }),
    });
    load();
  };

  const handleSaveFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFx(true);
    try {
      await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "fx_override",
          enabled: fxEnabled,
          rate: Number(fxRate),
        }),
      });
      load();
    } finally {
      setSavingFx(false);
    }
  };

  const handleRunBatchSync = async () => {
    setRunningCron(true);
    setCronMsg(null);
    try {
      const res = await fetch("/api/cron/sync-batch?batch=20", {
        method: "POST",
      });
      const json = await res.json();
      setCronMsg(`Đã xử lý ${json.processed ?? 0} kênh.`);
      load();
    } finally {
      setRunningCron(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="h-56 flex items-center justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Quản trị hệ thống, RBAC & Sync Logs
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân quyền nhân sự, cấu hình tỷ giá USD/VND và giám sát đồng bộ YouTube API.
          </p>
        </div>

        <button
          onClick={handleRunBatchSync}
          disabled={runningCron}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningCron ? "animate-spin" : ""}`} />
          <span>{runningCron ? "Đang chạy Batch Sync..." : "Chạy Batch Sync (20 kênh)"}</span>
        </button>
      </div>

      {cronMsg && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs text-blue-800">
          {cronMsg}
        </div>
      )}

      {/* Exchange Rate Config */}
      <form
        onSubmit={handleSaveFx}
        className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <DollarSign className="h-4 w-4 text-emerald-600" />
            <span>Tỷ giá quy đổi USD → VND</span>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Hiện tại: {formatExactNumber(data?.exchangeRate.rate)} ₫/$ (nguồn:{" "}
            {data?.exchangeRate.source})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={fxEnabled}
              onChange={(e) => setFxEnabled(e.target.checked)}
              className="h-4 w-4 accent-slate-900"
            />
            <span>Dùng tỷ giá cố định do Admin nhập tay (ghi đè tỷ giá tự động hàng ngày)</span>
          </label>

          <input
            type="number"
            disabled={!fxEnabled}
            value={fxRate}
            onChange={(e) => setFxRate(Number(e.target.value))}
            className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums disabled:bg-slate-100"
          />

          <button
            type="submit"
            disabled={savingFx}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            {savingFx ? "Đang lưu..." : "Lưu cấu hình tỷ giá"}
          </button>
        </div>
      </form>

      {/* RBAC Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-slate-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Phân quyền nhân sự (RBAC)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2.5 px-4">Nhân sự</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Vai trò</th>
                <th className="py-2.5 px-4">Quyền xem Doanh thu / RPM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">
                    {u.fullName}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-500 font-mono">
                    {u.email}
                  </td>
                  <td className="py-2.5 px-4">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        handleUpdateUser(
                          u.id,
                          e.target.value as "admin" | "manager" | "viewer",
                          u.canViewRevenue
                        )
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="admin">Admin</option>
                      <option value="manager">Manager</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </td>
                  <td className="py-2.5 px-4">
                    <label className="inline-flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        disabled={u.role === "admin" || u.role === "viewer"}
                        checked={
                          u.role === "admin"
                            ? true
                            : u.role === "viewer"
                            ? false
                            : u.canViewRevenue
                        }
                        onChange={(e) =>
                          handleUpdateUser(u.id, u.role, e.target.checked)
                        }
                        className="h-4 w-4 accent-slate-900"
                      />
                      <span className="text-slate-600">
                        {u.role === "admin"
                          ? "Luôn bật"
                          : u.role === "viewer"
                          ? "Luôn ẩn"
                          : u.canViewRevenue
                          ? "Được xem"
                          : "Đang ẩn"}
                      </span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Sync Logs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Nhật ký đồng bộ gần nhất (Sync Logs)
          </h2>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {data?.syncLogs.length === 0 ? (
            <p className="p-6 text-center text-slate-500">Chưa có log đồng bộ nào.</p>
          ) : (
            data?.syncLogs.map((l) => (
              <div
                key={l.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  {l.status === "success" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
                  )}
                  <span className="font-semibold text-slate-900">
                    {l.channelTitle ?? "Hệ thống"}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                    {l.syncType}
                  </span>
                  <span className="text-slate-600">{l.message}</span>
                </div>
                <span className="text-slate-400">
                  {new Date(l.startedAt).toLocaleString("vi-VN")}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
