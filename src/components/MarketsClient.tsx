"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Plus, Trash2, ArrowRight, Loader2 } from "lucide-react";
import { formatCompactVi } from "@/lib/utils";

interface MarketStat {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string;
  channelCount: number;
  activeCount: number;
  views28d: number | null;
  estimated?: boolean;
  subscribersTotal: number | null;
}

export function MarketsClient({ userRole }: { userRole: string }) {
  const [markets, setMarkets] = useState<MarketStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/markets");
        const j = await res.json();
        if (!cancelled) setMarkets(j.markets ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/markets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: description || null, color }),
      });
      if (res.ok) {
        setName("");
        setDescription("");
        load();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xóa thị trường này? Các kênh thuộc thị trường sẽ chuyển về Chưa phân loại.")) {
      return;
    }
    await fetch(`/api/markets?id=${id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Quản lý Thị trường / Ngách nội dung
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Theo dõi quy mô kênh, lượt xem 28 ngày và tổng subscriber theo từng thị trường.
        </p>
      </div>

      {userRole !== "viewer" && (
        <form
          onSubmit={handleAdd}
          className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Tên thị trường / Ngách mới
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Nhạc Chill / Lofi US"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Mô tả ngắn
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú ngách nội dung..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Màu nhãn
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-12 rounded border border-slate-300 p-0.5 bg-white cursor-pointer"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm thị trường</span>
          </button>
        </form>
      )}

      {loading ? (
        <div className="h-48 flex items-center justify-center text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {markets.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: m.color }}
                    >
                      <Globe className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        {m.name}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {m.description || "Không có mô tả"}
                      </p>
                    </div>
                  </div>
                  {userRole === "admin" && (
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Tổng kênh</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {m.channelCount}
                    </p>
                    <p className="text-[10px] text-emerald-700 tabular-nums">
                      {m.activeCount} đang làm
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">View 28 ngày (đã ghi nhận)</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {m.views28d === null ? "—" : `${m.estimated ? "≈ " : ""}${formatCompactVi(m.views28d)}`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Tổng Sub</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {m.subscribersTotal === null ? "—" : formatCompactVi(m.subscribersTotal)}
                    </p>
                  </div>
                </div>
              </div>

              <Link
                href={`/?marketId=${m.id}`}
                className="inline-flex items-center justify-between text-xs font-medium text-blue-600 hover:text-blue-700 pt-2 border-t border-slate-100"
              >
                <span>Xem danh sách kênh thuộc thị trường này</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
