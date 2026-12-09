"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  FolderOpen,
  History,
  Loader2,
  MessageSquare,
  Plus,
  Radio,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import {
  CHANNEL_STATUSES,
  CREATION_STATUSES,
  MONETIZATION_STATUSES,
  OWNERSHIP_TYPES,
  RESOURCE_CATEGORIES,
  TASK_STATUSES,
} from "@/lib/constants";
import { formatExactNumber, formatFullDate } from "@/lib/utils";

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
  ownershipType: string;
  marketId: string | null;
  cmsNetwork: string | null;
  managerId: string | null;
  managerRole: string | null;
  managerAssignedAt: string | null;
  partnerName: string | null;
  managedSince: string | null;
  driveUrl: string | null;
  canvaUrl: string | null;
  notes: string | null;
  isRunningAds: boolean;
}

export function InfoTab({
  channel,
  markets,
  users,
  canEdit,
  onSaved,
}: {
  channel: ChannelInfoDetail;
  markets: { id: string; name: string }[];
  users: { id: string; fullName: string }[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    status: channel.status,
    monetizationStatus: channel.monetizationStatus,
    creationStatus: channel.creationStatus,
    ownershipType: channel.ownershipType,
    marketId: channel.marketId ?? "",
    cmsNetwork: channel.cmsNetwork ?? "",
    managerId: channel.managerId ?? "",
    managerRole: channel.managerRole ?? "",
    managerAssignedAt: channel.managerAssignedAt ?? "",
    partnerName: channel.partnerName ?? "",
    managedSince: channel.managedSince ?? "",
    driveUrl: channel.driveUrl ?? "",
    canvaUrl: channel.canvaUrl ?? "",
    notes: channel.notes ?? "",
    isRunningAds: channel.isRunningAds,
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/channels/${channel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          marketId: form.marketId || null,
          managerId: form.managerId || null,
          cmsNetwork: form.cmsNetwork || null,
          managerRole: form.managerRole || null,
          managerAssignedAt: form.managerAssignedAt || null,
          partnerName: form.partnerName || null,
          managedSince: form.managedSince || null,
          driveUrl: form.driveUrl || null,
          canvaUrl: form.canvaUrl || null,
          notes: form.notes || null,
        }),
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
    <form onSubmit={handleSave} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs">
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
            Quyền sở hữu
          </label>
          <select
            disabled={!canEdit}
            value={form.ownershipType}
            onChange={(e) => setForm({ ...form, ownershipType: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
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
            Network CMS / MCN
          </label>
          <input
            disabled={!canEdit}
            type="text"
            value={form.cmsNetwork}
            onChange={(e) => setForm({ ...form, cmsNetwork: e.target.value })}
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
            Vai trò phụ trách
          </label>
          <input
            disabled={!canEdit}
            type="text"
            value={form.managerRole}
            onChange={(e) => setForm({ ...form, managerRole: e.target.value })}
            placeholder="VD: Channel Leader / Editor"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          />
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

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Đối tác
          </label>
          <input
            disabled={!canEdit}
            type="text"
            value={form.partnerName}
            onChange={(e) => setForm({ ...form, partnerName: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Thư mục Google Drive
          </label>
          <input
            disabled={!canEdit}
            type="url"
            value={form.driveUrl}
            onChange={(e) => setForm({ ...form, driveUrl: e.target.value })}
            placeholder="https://drive.google.com/..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Thiết kế Canva
          </label>
          <input
            disabled={!canEdit}
            type="url"
            value={form.canvaUrl}
            onChange={(e) => setForm({ ...form, canvaUrl: e.target.value })}
            placeholder="https://www.canva.com/..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>
      </div>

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

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          Ghi chú chiến lược, lịch sử quản lý & kiếm tiền
        </label>
        <textarea
          disabled={!canEdit}
          rows={3}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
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

/* -------------------- TAB CÔNG VIỆC -------------------- */
interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  status: "todo" | "in_progress" | "done";
}

export function TasksTab({
  channelId,
  users,
  canEdit,
}: {
  channelId: string;
  users: { id: string; fullName: string }[];
  canEdit: boolean;
}) {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/tasks`);
        const j = await res.json();
        if (!cancelled) setTasks(j.tasks ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId, reloadTick]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch(`/api/channels/${channelId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        assigneeId: assigneeId || null,
        dueDate: dueDate || null,
      }),
    });
    setTitle("");
    setDueDate("");
    load();
  };

  const handleStatusChange = async (taskId: string, status: string) => {
    await fetch(`/api/channels/${channelId}/tasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, status }),
    });
    load();
  };

  const handleDelete = async (taskId: string) => {
    await fetch(`/api/channels/${channelId}/tasks?taskId=${taskId}`, {
      method: "DELETE",
    });
    load();
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canEdit && (
        <form
          onSubmit={handleAdd}
          className="flex flex-wrap gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nhập công việc mới cho kênh..."
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Người làm</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm việc
          </button>
        </form>
      )}

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {tasks.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            Chưa có công việc nào.
          </p>
        ) : (
          tasks.map((t) => (
            <div
              key={t.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <button
                  disabled={!canEdit}
                  onClick={() =>
                    handleStatusChange(t.id, t.status === "done" ? "todo" : "done")
                  }
                  className="mt-0.5 text-slate-400 hover:text-emerald-600"
                >
                  {t.status === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </button>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      t.status === "done"
                        ? "line-through text-slate-400"
                        : "text-slate-900"
                    }`}
                  >
                    {t.title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {t.assigneeName ?? "Chưa gán"} • Hạn:{" "}
                    {t.dueDate ? formatFullDate(t.dueDate) : "Không"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  disabled={!canEdit}
                  value={t.status}
                  onChange={(e) => handleStatusChange(t.id, e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {canEdit && (
                  <button
                    onClick={() => handleDelete(t.id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------- TAB TÀI NGUYÊN & THƯ MỤC -------------------- */
interface ResourceRow {
  id: string;
  title: string;
  category: string;
  url: string;
  note: string | null;
}

export function ResourcesTab({
  channelId,
  canEdit,
}: {
  channelId: string;
  canEdit: boolean;
}) {
  const [items, setItems] = useState<ResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("drive");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/resources`);
        const j = await res.json();
        if (!cancelled) setItems(j.resources ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId, reloadTick]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`/api/channels/${channelId}/resources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, category, url, note: note || null }),
    });
    setTitle("");
    setUrl("");
    setNote("");
    load();
  };

  const handleDelete = async (resourceId: string) => {
    await fetch(`/api/channels/${channelId}/resources?resourceId=${resourceId}`, {
      method: "DELETE",
    });
    load();
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canEdit && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên tài nguyên / thư mục"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {RESOURCE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm link
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.length === 0 ? (
          <p className="col-span-full p-6 text-center text-xs text-slate-500 rounded-xl border border-slate-200 bg-white">
            Chưa có tài nguyên hoặc thư mục nào.
          </p>
        ) : (
          items.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <FolderOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-blue-600 hover:underline truncate inline-flex items-center gap-1"
                    >
                      <span>{r.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                      {r.category}
                    </span>
                  </div>
                  {r.note && (
                    <p className="text-xs text-slate-500 mt-0.5">{r.note}</p>
                  )}
                </div>
              </div>
              {canEdit && (
                <button
                  onClick={() => handleDelete(r.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------- TAB LIVE SETUP -------------------- */
export function LiveSetupTab({
  channelId,
  canEdit,
}: {
  channelId: string;
  canEdit: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [allowKey, setAllowKey] = useState(false);
  const [streamUrl, setStreamUrl] = useState("");
  const [streamKey, setStreamKey] = useState("");
  const [streamKeyMasked, setStreamKeyMasked] = useState("");
  const [preset, setPreset] = useState("1080p60");
  const [notes, setNotes] = useState("");
  const [checklist, setChecklist] = useState<
    { id: string; label: string; checked: boolean }[]
  >([]);
  const [newCheck, setNewCheck] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/live-setup`);
        const j = await res.json();
        if (!cancelled) {
          setAllowKey(Boolean(j.allowStreamKey));
          const s = j.setup ?? {};
          setStreamUrl(s.streamUrl ?? "");
          setStreamKey(s.streamKey ?? "");
          setStreamKeyMasked(s.streamKeyMasked ?? "");
          setPreset(s.resolutionPreset ?? "1080p60");
          setChecklist(s.checklist ?? []);
          setNotes(s.notes ?? "");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    await fetch(`/api/channels/${channelId}/live-setup`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        streamUrl,
        streamKey: streamKey || undefined,
        resolutionPreset: preset,
        checklist,
        notes,
      }),
    });
    setSaving(false);
    setMsg("Đã lưu cấu hình Live Setup");
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Radio className="h-4 w-4 text-rose-500" />
          <span>Thông số luồng Livestream</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Stream Server URL
            </label>
            <input
              disabled={!canEdit}
              type="text"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Stream Key (Mã hóa AES-256)
            </label>
            {allowKey ? (
              <input
                disabled={!canEdit}
                type="password"
                value={streamKey}
                onChange={(e) => setStreamKey(e.target.value)}
                placeholder={streamKeyMasked || "Nhập stream key mới..."}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            ) : (
              <input
                disabled
                type="text"
                value="•••••••• (Ẩn với Viewer)"
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-mono text-slate-400"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Preset cấu hình
            </label>
            <select
              disabled={!canEdit}
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="1080p60">1080p 60fps (6000 Kbps)</option>
              <option value="1080p30">1080p 30fps (4500 Kbps)</option>
              <option value="720p30">720p 30fps (2500 Kbps)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Ghi chú kỹ thuật OBS / VPS
            </label>
            <input
              disabled={!canEdit}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
        <p className="text-xs font-semibold text-slate-700">
          Checklist trước khi lên sóng
        </p>
        {checklist.map((item) => (
          <label key={item.id} className="flex items-center gap-2 text-sm">
            <input
              disabled={!canEdit}
              type="checkbox"
              checked={item.checked}
              onChange={(e) =>
                setChecklist(
                  checklist.map((c) =>
                    c.id === item.id ? { ...c, checked: e.target.checked } : c
                  )
                )
              }
              className="h-4 w-4 accent-slate-900"
            />
            <span className={item.checked ? "line-through text-slate-400" : ""}>
              {item.label}
            </span>
          </label>
        ))}

        {canEdit && (
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newCheck}
              onChange={(e) => setNewCheck(e.target.value)}
              placeholder="Thêm mục checklist..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCheck.trim()) return;
                setChecklist([
                  ...checklist,
                  { id: String(Date.now()), label: newCheck.trim(), checked: false },
                ]);
                setNewCheck("");
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50"
            >
              + Thêm
            </button>
          </div>
        )}
      </div>

      {canEdit && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-emerald-700 font-medium">{msg}</span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Đang lưu..." : "Lưu Live Setup"}</span>
          </button>
        </div>
      )}
    </form>
  );
}

/* -------------------- TAB THẢO LUẬN -------------------- */
interface CommentRow {
  id: string;
  authorName: string | null;
  authorRole: string | null;
  content: string;
  createdAt: string;
}

export function CommentsTab({
  channelId,
  canComment,
}: {
  channelId: string;
  canComment: boolean;
}) {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [content, setContent] = useState("");
  const [posting, setPosting] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/comments`);
        const j = await res.json();
        if (!cancelled) setComments(j.comments ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channelId, reloadTick]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setPosting(true);
    try {
      await fetch(`/api/channels/${channelId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      setContent("");
      load();
    } finally {
      setPosting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canComment && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Nhập bình luận hoặc trao đổi nội bộ về kênh..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={posting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>Gửi</span>
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        {comments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            <MessageSquare className="h-5 w-5 mx-auto mb-1 text-slate-400" />
            Chưa có thảo luận nào cho kênh này.
          </div>
        ) : (
          comments.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  {c.authorName ?? "Nhân sự"}
                </span>
                <span className="text-slate-400">
                  {new Date(c.createdAt).toLocaleString("vi-VN")}
                </span>
              </div>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">
                {c.content}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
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
