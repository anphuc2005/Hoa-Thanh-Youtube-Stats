"use client";

import React, { useMemo, useState } from "react";
import { X, Plus, Link2, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import {
  CHANNEL_STATUSES,
  CREATION_STATUSES,
  MONETIZATION_STATUSES,
  OWNERSHIP_TYPES,
} from "@/lib/constants";

interface AddChannelModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  markets: { id: string; name: string }[];
  managers: { id: string; fullName: string }[];
  isManagerRole: boolean;
}

export function AddChannelModal({
  open,
  onClose,
  onSuccess,
  markets,
  managers,
  isManagerRole,
}: AddChannelModalProps) {
  const [linksText, setLinksText] = useState("");
  const [status, setStatus] = useState<string>("Chưa Làm");
  const [monetizationStatus, setMonetizationStatus] = useState<string>("Chưa gán");
  const [creationStatus, setCreationStatus] = useState<string>("Đã tạo kênh");
  const [ownershipType, setOwnershipType] = useState<string>("Nội bộ");
  const [marketId, setMarketId] = useState<string>("");
  const [managerId, setManagerId] = useState<string>("");
  const [cmsNetwork, setCmsNetwork] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
    failed?: { raw: string; reason: string }[];
  } | null>(null);

  const lineCount = useMemo(
    () =>
      linksText
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean).length,
    [linksText]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          linksText,
          status,
          monetizationStatus,
          creationStatus,
          ownershipType,
          marketId: marketId || null,
          managerId: managerId || null,
          cmsNetwork: cmsNetwork.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setResult({
          ok: false,
          message: json.error ?? "Không thể thêm kênh",
          failed: json.failed,
        });
      } else {
        setResult({
          ok: true,
          message:
            json.message ??
            `Đã thêm ${json.addedCount} kênh mới${
              json.skippedDuplicates > 0
                ? `, bỏ qua ${json.skippedDuplicates} kênh đã tồn tại`
                : ""
            }.`,
          failed: json.failed,
        });
        setLinksText("");
        onSuccess();
      }
    } catch {
      setResult({ ok: false, message: "Lỗi kết nối máy chủ" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Thêm Kênh YouTube bằng Link
              </h2>
              <p className="text-xs text-slate-500">
                Hỗ trợ dán 1 link hoặc hàng loạt nhiều dòng cùng lúc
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Danh sách Link / Channel ID YouTube
              </label>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Đã nhập: {lineCount} dòng
              </span>
            </div>
            <textarea
              rows={5}
              required
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              placeholder={`Dán mỗi dòng 1 link kênh hoặc link video bất kỳ của kênh:\nhttps://www.youtube.com/@hoathanhlofi\nhttps://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx\nhttps://youtu.be/dQw4w9WgXcQ`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Trạng thái mặc định cho lô
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                Trạng thái kiếm tiền
              </label>
              <select
                value={monetizationStatus}
                onChange={(e) => setMonetizationStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                Thị trường / Ngách
              </label>
              <select
                value={marketId}
                onChange={(e) => setMarketId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chưa chọn --</option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {!isManagerRole && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Người phụ trách
                </label>
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Chưa gán (Kho chờ làm) --</option>
                  {managers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Quyền sở hữu
              </label>
              <select
                value={ownershipType}
                onChange={(e) => setOwnershipType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {OWNERSHIP_TYPES.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tạo kênh
              </label>
              <select
                value={creationStatus}
                onChange={(e) => setCreationStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {CREATION_STATUSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Network CMS / MCN
              </label>
              <input
                type="text"
                value={cmsNetwork}
                onChange={(e) => setCmsNetwork(e.target.value)}
                placeholder="VD: Beo MCN (để trống nếu không)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Ghi chú nhanh
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ghi chú chung cho lô kênh..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {result && (
            <div
              className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                result.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium">
                {result.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{result.message}</span>
              </div>
              {result.failed && result.failed.length > 0 && (
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {result.failed.map((f, idx) => (
                    <li key={idx}>
                      <span className="font-mono">{f.raw}</span>: {f.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || lineCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang lấy dữ liệu...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Thêm {lineCount > 0 ? `${lineCount} kênh` : "kênh"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
