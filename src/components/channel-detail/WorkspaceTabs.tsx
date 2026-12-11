"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  CHANNEL_STATUSES,
  CREATION_STATUSES,
  MONETIZATION_STATUSES,
} from "@/lib/constants";
import { generateTotp, isValidBase32Secret } from "@/lib/totp";
import { formatExactNumber } from "@/lib/utils";

/* -------------------- LIVE 2FA TOTP WIDGET -------------------- */
function LiveTotpBox({ secret }: { secret: string }) {
  const [totp, setTotp] = useState<{ code: string; secondsLeft: number } | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const valid = isValidBase32Secret(secret);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;

    const update = async () => {
      const res = await generateTotp(secret);
      if (!cancelled) setTotp(res);
    };

    void update();
    const timer = setInterval(() => {
      void update();
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [secret, valid]);

  if (!valid || !totp) return null;

  const formattedCode = `${totp.code.slice(0, 3)} ${totp.code.slice(3)}`;

  const handleCopyOtp = async () => {
    await navigator.clipboard.writeText(totp.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
        <div>
          <p className="text-[11px] text-emerald-700 font-medium">
            Mã OTP 6 số (còn {totp.secondsLeft}s)
          </p>
          <p className="text-lg font-bold font-mono tracking-wider text-emerald-900 tabular-nums">
            {formattedCode}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopyOtp}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-emerald-300 text-xs font-medium text-emerald-800 hover:bg-emerald-100 shrink-0"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            <span>Đã copy</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            <span>Copy OTP</span>
          </>
        )}
      </button>
    </div>
  );
}

/* -------------------- TAB THÔNG TIN -------------------- */
export interface ChannelInfoDetail {
  id: string;
  youtubeChannelId: string;
  title: string;
  subscriberCount: number;
  videoCount: number;
  status: string;
  monetizationStatus: string;
  creationStatus: string;
  marketId: string | null;
  cmsNetwork: string | null;
  managerId: string | null;
  managerAssignedAt: string | null;
  managedSince: string | null;
  notes: string | null;
  isRunningAds: boolean;
  accountEmail: string | null;
  accountPassword: string | null;
  recoveryEmail: string | null;
  twoFactorSecret: string | null;
}

export function InfoTab({
  channel,
  markets,
  users,
  canEdit,
  canViewCredentials,
  onSaved,
}: {
  channel: ChannelInfoDetail;
  markets: { id: string; name: string }[];
  users: { id: string; fullName: string }[];
  canEdit: boolean;
  canViewCredentials: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    status: channel.status,
    monetizationStatus: channel.monetizationStatus,
    creationStatus: channel.creationStatus,
    marketId: channel.marketId ?? "",
    cmsNetwork: channel.cmsNetwork ?? "",
    managerId: channel.managerId ?? "",
    managedSince: channel.managedSince ?? "",
    notes: channel.notes ?? "",
    isRunningAds: channel.isRunningAds,
    accountEmail: channel.accountEmail ?? "",
    accountPassword: channel.accountPassword ?? "",
    recoveryEmail: channel.recoveryEmail ?? "",
    twoFactorSecret: channel.twoFactorSecret ?? "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleCopy = async (field: string, value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        status: form.status,
        monetizationStatus: form.monetizationStatus,
        creationStatus: form.creationStatus,
        marketId: form.marketId || null,
        cmsNetwork: form.cmsNetwork || null,
        managerId: form.managerId || null,
        managedSince: form.managedSince || null,
        notes: form.notes || null,
        isRunningAds: form.isRunningAds,
      };

      if (canViewCredentials) {
        payload.accountEmail = form.accountEmail || null;
        payload.accountPassword = form.accountPassword || null;
        payload.recoveryEmail = form.recoveryEmail || null;
        payload.twoFactorSecret = form.twoFactorSecret || null;
      }

      const res = await fetch(`/api/channels/${channel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setMsg("Đã lưu thông tin kênh");
        onSaved();
      } else {
        const j = await res.json();
        setMsg(j.error ?? "Lỗi khi lưu");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white rounded-xl border border-slate-200 p-3.5 text-xs">
        <div>
          <span className="text-slate-500">Channel ID:</span>
          <p className="font-mono font-medium text-slate-900 mt-0.5">
            {channel.youtubeChannelId}
          </p>
        </div>
        <div>
          <span className="text-slate-500">Tổng người đăng ký:</span>
          <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
            {formatExactNumber(channel.subscriberCount)} sub
          </p>
        </div>
        <div>
          <span className="text-slate-500">Tổng số video:</span>
          <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
            {formatExactNumber(channel.videoCount)} video
          </p>
        </div>
      </div>

      {/* General Management Fields */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Thông tin vận hành
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Trạng thái vận hành
            </label>
            <select
              disabled={!canEdit}
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {CHANNEL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Kiếm tiền
            </label>
            <select
              disabled={!canEdit}
              value={form.monetizationStatus}
              onChange={(e) =>
                setForm({ ...form, monetizationStatus: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {MONETIZATION_STATUSES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Tạo kênh
            </label>
            <select
              disabled={!canEdit}
              value={form.creationStatus}
              onChange={(e) => setForm({ ...form, creationStatus: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {CREATION_STATUSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Thị trường / Ngách
            </label>
            <select
              disabled={!canEdit}
              value={form.marketId}
              onChange={(e) => setForm({ ...form, marketId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">-- Chưa chọn --</option>
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              GA - CMS
            </label>
            <input
              disabled={!canEdit}
              type="text"
              value={form.cmsNetwork}
              onChange={(e) => setForm({ ...form, cmsNetwork: e.target.value })}
              placeholder="VD: GA Hoa Thanh 01 / CMS"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Nhân sự phụ trách
            </label>
            <select
              disabled={!canEdit}
              value={form.managerId}
              onChange={(e) => setForm({ ...form, managerId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">-- Chưa gán --</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Ngày tiếp nhận quản lý
            </label>
            <input
              disabled={!canEdit}
              type="date"
              value={form.managedSince}
              onChange={(e) => setForm({ ...form, managedSince: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Account Credentials Card (Encrypted AES-256-GCM, Admin & assigned Manager only) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-600" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Thông tin tài khoản kênh (Mã hóa AES-256)
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Chỉ Admin & Quản lý phụ trách kênh thấy
          </span>
        </div>

        {!canViewCredentials ? (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex items-center gap-2 text-xs text-slate-500">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Tài khoản hiện tại không có quyền xem thông tin đăng nhập (Email, Mật khẩu, 2FA) của kênh này.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Email đăng nhập
              </label>
              <div className="flex gap-1.5">
                <input
                  disabled={!canEdit}
                  type="email"
                  value={form.accountEmail}
                  onChange={(e) =>
                    setForm({ ...form, accountEmail: e.target.value })
                  }
                  placeholder="channel@gmail.com"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
                />
                <button
                  type="button"
                  disabled={!form.accountEmail}
                  onClick={() => handleCopy("email", form.accountEmail)}
                  title="Copy Email"
                  className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  {copiedField === "email" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Mật khẩu
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    disabled={!canEdit}
                    type={showPassword ? "text" : "password"}
                    value={form.accountPassword}
                    onChange={(e) =>
                      setForm({ ...form, accountPassword: e.target.value })
                    }
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 pl-3 pr-9 py-2 text-sm font-mono disabled:bg-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!form.accountPassword}
                  onClick={() => handleCopy("password", form.accountPassword)}
                  title="Copy Mật khẩu"
                  className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  {copiedField === "password" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Recovery Email */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Email khôi phục
              </label>
              <div className="flex gap-1.5">
                <input
                  disabled={!canEdit}
                  type="email"
                  value={form.recoveryEmail}
                  onChange={(e) =>
                    setForm({ ...form, recoveryEmail: e.target.value })
                  }
                  placeholder="recovery@gmail.com"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
                />
                <button
                  type="button"
                  disabled={!form.recoveryEmail}
                  onClick={() => handleCopy("recovery", form.recoveryEmail)}
                  title="Copy Email khôi phục"
                  className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  {copiedField === "recovery" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* 2FA Secret / Live TOTP */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                2FA (Secret Key Base32 hoặc mã dự phòng)
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    disabled={!canEdit}
                    type={showTwoFactor ? "text" : "password"}
                    value={form.twoFactorSecret}
                    onChange={(e) =>
                      setForm({ ...form, twoFactorSecret: e.target.value })
                    }
                    placeholder="VD: JBSWY3DPEHPK3PXP..."
                    className="w-full rounded-lg border border-slate-300 pl-3 pr-9 py-2 text-sm font-mono disabled:bg-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTwoFactor((v) => !v)}
                    title={showTwoFactor ? "Ẩn chuỗi 2FA" : "Hiện chuỗi 2FA"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showTwoFactor ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!form.twoFactorSecret}
                  onClick={() => handleCopy("2fa", form.twoFactorSecret)}
                  title="Copy chuỗi 2FA"
                  className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  {copiedField === "2fa" ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
              <LiveTotpBox secret={form.twoFactorSecret} />
            </div>
          </div>
        )}
      </div>

      {/* ADS Toggle */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 bg-white">
        <div>
          <p className="text-sm font-medium text-slate-900">Đang chạy ADS</p>
          <p className="text-xs text-slate-500">
            Đánh dấu nhãn Đang chạy ADS ở danh sách kênh
          </p>
        </div>
        <input
          disabled={!canEdit}
          type="checkbox"
          checked={form.isRunningAds}
          onChange={(e) => setForm({ ...form, isRunningAds: e.target.checked })}
          className="h-4 w-4 accent-slate-900"
        />
      </div>

      {/* Notes */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          Ghi chú chiến lược, lịch sử quản lý & kiếm tiền
        </label>
        <textarea
          disabled={!canEdit}
          rows={3}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
        />
      </div>

      {canEdit && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-emerald-700 font-medium">{msg}</span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Đang lưu..." : "Lưu thông tin"}</span>
          </button>
        </div>
      )}
    </form>
  );
}

/* -------------------- TAB LỊCH SỬ -------------------- */
interface AuditRow {
  id: string;
  action: string;
  actorName: string | null;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  createdAt: string;
}

export function AuditLogsTab({ channelId }: { channelId: string }) {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/audit-logs`);
        const j = await res.json();
        if (!cancelled) setLogs(j.logs ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId]);

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
      {logs.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          <History className="h-5 w-5 mx-auto mb-1 text-slate-400" />
          Chưa có lịch sử thay đổi nào.
        </div>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">
                {l.action} —{" "}
                <span className="font-normal text-slate-600">
                  {l.actorName ?? "Hệ thống"}
                </span>
              </span>
              <span className="text-slate-400">
                {new Date(l.createdAt).toLocaleString("vi-VN")}
              </span>
            </div>
            {l.changes && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(l.changes).map(([field, diff]) => (
                  <span
                    key={field}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]"
                  >
                    {field}: {String(diff.from ?? "—")} → {String(diff.to ?? "—")}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
