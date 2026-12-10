"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  Layers,
  LayoutGrid,
  Table2,
  BarChart3,
  Plus,
  Download,
  ExternalLink,
  ArrowUpDown,
  X,
  UserCheck,
  AlertTriangle,
} from "lucide-react";
import { YoutubeIcon } from "./YoutubeIcon";
import {
  CHANNEL_STATUSES,
  CREATION_STATUSES,
  GROUP_BY_OPTIONS,
  MONETIZATION_BADGE_MAP,
  MONETIZATION_STATUSES,
  OWNERSHIP_TYPES,
  STATUS_BADGE_MAP,
} from "@/lib/constants";
import { formatCompactVi, formatShortDate } from "@/lib/utils";
import type {
  ChannelListItem,
  FacetCounts,
} from "@/services/channel-queries";
import { Sparkline } from "./Sparkline";
import { AddChannelModal } from "./AddChannelModal";
import { OverviewChartModal } from "./OverviewChartModal";
import { ChannelDetailModal } from "./ChannelDetailModal";
import type { ShellUser } from "./AppShell";

interface ChannelsWorkspaceProps {
  initialUser: ShellUser;
  pendingMode?: boolean;
}

interface ChannelsApiResponse {
  items: ChannelListItem[];
  totalFiltered: number;
  facets: FacetCounts;
  markets: { id: string; name: string; color: string }[];
  managers: { id: string; fullName: string; online: boolean }[];
}

export function ChannelsWorkspace({
  initialUser,
  pendingMode = false,
}: ChannelsWorkspaceProps) {
  const searchParams = useSearchParams();
  const initialChannelId = searchParams.get("channelId");
  const initialMarketId = searchParams.get("marketId") ?? "";

  const [viewMode, setViewMode] = useState<"table" | "card">("table");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(
    pendingMode ? [] : []
  );
  const [selectedMonetizations, setSelectedMonetizations] = useState<string[]>([]);
  const [selectedCreations, setSelectedCreations] = useState<string[]>([]);
  const [selectedOwnerships, setSelectedOwnerships] = useState<string[]>([]);
  const [selectedMarketId, setSelectedMarketId] = useState<string>(initialMarketId);
  const [groupBy, setGroupBy] = useState<string>("none");
  const [sortBy, setSortBy] = useState<string>("24h");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(
    initialChannelId
  );

  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [data, setData] = useState<ChannelsApiResponse | null>(null);
  const [fetchedKey, setFetchedKey] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filterQueryString = useMemo(() => {
    const p = new URLSearchParams();
    if (debouncedSearch) p.set("search", debouncedSearch);
    if (selectedStatuses.length) p.set("status", selectedStatuses.join(","));
    if (selectedMonetizations.length)
      p.set("monetization", selectedMonetizations.join(","));
    if (selectedCreations.length) p.set("creation", selectedCreations.join(","));
    if (selectedOwnerships.length) p.set("ownership", selectedOwnerships.join(","));
    if (selectedMarketId) p.set("marketId", selectedMarketId);
    if (pendingMode) p.set("pendingOnly", "true");
    p.set("sortBy", sortBy);
    p.set("sortDir", sortDir);
    p.set("page", String(page));
    p.set("limit", "100");
    return p.toString();
  }, [
    debouncedSearch,
    selectedStatuses,
    selectedMonetizations,
    selectedCreations,
    selectedOwnerships,
    selectedMarketId,
    pendingMode,
    sortBy,
    sortDir,
    page,
  ]);

  const [reloadTick, setReloadTick] = useState(0);

  const loadData = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  // Derived loading flag: true whenever the data on screen does not match the
  // current filters yet. Gives instant visual feedback on every filter/sort/
  // search change without an extra render pass.
  const requestKey = `${filterQueryString}|${reloadTick}`;
  const loading = fetchedKey !== requestKey;

  useEffect(() => {
    // Abort the previous in-flight request when filters change quickly
    // (typing, toggling several filters) so stale responses never overwrite
    // newer ones and the network stays free for the latest request.
    const controller = new AbortController();
    const key = `${filterQueryString}|${reloadTick}`;
    (async () => {
      try {
        const res = await fetch(`/api/channels?${filterQueryString}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as ChannelsApiResponse;
        if (res.ok) setData(json);
        setFetchedKey(key);
      } catch {
        // aborted or network error: keep showing the previous data
      }
    })();
    return () => controller.abort();
  }, [filterQueryString, reloadTick]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir(col === "title" || col === "market" ? "asc" : "desc");
    }
  };

  const toggleFilterOption = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setPage(1);
    if (list.includes(value)) {
      setList(list.filter((v) => v !== value));
    } else {
      setList([...list, value]);
    }
  };

  const clearAllFilters = () => {
    setSelectedStatuses([]);
    setSelectedMonetizations([]);
    setSelectedCreations([]);
    setSelectedOwnerships([]);
    setSelectedMarketId("");
    setPage(1);
  };

  const activeFilterCount =
    selectedStatuses.length +
    selectedMonetizations.length +
    selectedCreations.length +
    selectedOwnerships.length +
    (selectedMarketId ? 1 : 0);

  const groupedItems = useMemo(() => {
    const items = data?.items ?? [];
    if (groupBy === "none") {
      return [{ key: "all", label: null, online: null as boolean | null, items }];
    }

    const map = new Map<
      string,
      { key: string; label: string; online: boolean | null; items: ChannelListItem[] }
    >();

    for (const item of items) {
      let key = "unassigned";
      let label = "Chưa gán";
      let online: boolean | null = null;

      if (groupBy === "manager") {
        key = item.managerId ?? "unassigned";
        label = item.managerName ?? "Chưa gán người quản lý";
        online = item.managerId ? item.managerOnline : null;
      } else if (groupBy === "status") {
        key = item.status;
        label = item.status;
      } else if (groupBy === "monetization") {
        key = item.monetizationStatus;
        label = item.monetizationStatus;
      } else if (groupBy === "creation") {
        key = item.creationStatus;
        label = item.creationStatus;
      } else if (groupBy === "ownership") {
        key = item.ownershipType;
        label = item.ownershipType;
      }

      const existing = map.get(key) ?? { key, label, online, items: [] };
      existing.items.push(item);
      map.set(key, existing);
    }

    return Array.from(map.values());
  }, [data?.items, groupBy]);

  const handleClaim = async (e: React.MouseEvent, channelId: string) => {
    e.stopPropagation();
    setClaimingId(channelId);
    try {
      const res = await fetch(`/api/channels/${channelId}/claim`, {
        method: "POST",
      });
      if (res.ok) {
        loadData();
      }
    } finally {
      setClaimingId(null);
    }
  };

  const renderConnectionBadge = (item: ChannelListItem) => {
    if (item.googleConnectionStatus === "disconnected") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
          Chưa kết nối
        </span>
      );
    }
    if (item.googleConnectionStatus === "expiring_soon") {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="h-2.5 w-2.5" />
          Token sắp hết hạn
        </span>
      );
    }
    if (item.googleConnectionStatus === "expired") {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
          <AlertTriangle className="h-2.5 w-2.5" />
          Hết hạn OAuth
        </span>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Page Title & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {pendingMode ? "Kho kênh chờ làm" : "Kênh YouTube"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {pendingMode
              ? "Danh sách kênh chưa làm hoặc chưa có nhân sự phụ trách — bấm Nhận kênh để quản lý."
              : "Theo dõi nhanh quy mô, xu hướng lượt xem 28 ngày, số liệu ngày gần nhất và Analytics từng kênh."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/channels/export?${filterQueryString}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Xuất CSV</span>
          </a>

          {!pendingMode && (
            <button
              onClick={() => setOverviewOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
              <span>Biểu đồ</span>
            </button>
          )}

          {initialUser.role !== "viewer" && (
            <button
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm Kênh YouTube</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter / Search / Grouping Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2.5 relative">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm kiếm tên kênh, Channel ID, thị trường, người quản lý..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        {/* Filter Button + Popover */}
        <div className="relative">
          <button
            onClick={() => setFilterOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              activeFilterCount > 0
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Lọc</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[11px] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filterOpen && (
            <div className="absolute left-0 md:right-0 md:left-auto mt-2 w-[340px] sm:w-[540px] rounded-xl border border-slate-200 bg-white shadow-xl p-4 z-40 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-slate-900">
                  Bộ lọc nâng cao (Tổng hệ thống: {data?.facets.totalAll ?? 0} kênh)
                </span>
                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      onClick={clearAllFilters}
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      Xóa lọc
                    </button>
                  )}
                  <button
                    onClick={() => setFilterOpen(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[60vh] overflow-y-auto pr-1">
                {/* Status */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Trạng thái
                  </p>
                  {CHANNEL_STATUSES.map((st) => {
                    const active = selectedStatuses.includes(st);
                    const count = data?.facets.status[st] ?? 0;
                    return (
                      <button
                        key={st}
                        onClick={() =>
                          toggleFilterOption(
                            selectedStatuses,
                            setSelectedStatuses,
                            st
                          )
                        }
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                          active
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <span>{st}</span>
                        <span className="tabular-nums opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Monetization + Creation + Ownership */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Kiếm tiền
                    </p>
                    {MONETIZATION_STATUSES.map((m) => {
                      const active = selectedMonetizations.includes(m);
                      const count = data?.facets.monetization[m] ?? 0;
                      return (
                        <button
                          key={m}
                          onClick={() =>
                            toggleFilterOption(
                              selectedMonetizations,
                              setSelectedMonetizations,
                              m
                            )
                          }
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span>{m}</span>
                          <span className="tabular-nums opacity-80">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Tạo kênh
                    </p>
                    {CREATION_STATUSES.map((c) => {
                      const active = selectedCreations.includes(c);
                      const count = data?.facets.creation[c] ?? 0;
                      return (
                        <button
                          key={c}
                          onClick={() =>
                            toggleFilterOption(
                              selectedCreations,
                              setSelectedCreations,
                              c
                            )
                          }
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span>{c}</span>
                          <span className="tabular-nums opacity-80">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Quyền sở hữu
                    </p>
                    {OWNERSHIP_TYPES.map((o) => {
                      const active = selectedOwnerships.includes(o);
                      const count = data?.facets.ownership[o] ?? 0;
                      return (
                        <button
                          key={o}
                          onClick={() =>
                            toggleFilterOption(
                              selectedOwnerships,
                              setSelectedOwnerships,
                              o
                            )
                          }
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span>{o}</span>
                          <span className="tabular-nums opacity-80">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Group By */}
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
          <Layers className="h-3.5 w-3.5 text-slate-500" />
          <span className="text-slate-500 hidden sm:inline">Gom nhóm:</span>
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="bg-transparent font-medium text-slate-800 focus:outline-none"
          >
            {GROUP_BY_OPTIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        {/* View Mode Switch */}
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
          <button
            onClick={() => setViewMode("table")}
            title="Dạng bảng"
            className={`p-1.5 rounded-md ${
              viewMode === "table"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Table2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode("card")}
            title="Dạng thẻ"
            className={`p-1.5 rounded-md ${
              viewMode === "card"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>

        {/* Counter */}
        <div className="ml-auto text-xs text-slate-500 tabular-nums">
          Hiển thị{" "}
          <span className="font-semibold text-slate-900">
            {data?.totalFiltered ?? 0}
          </span>{" "}
          / {data?.facets.totalAll ?? 0} kênh
        </div>
      </div>

      {/* Main Content */}
      {loading && data && (
        <div className="relative h-0.5 -mt-2 overflow-hidden rounded-full bg-slate-200">
          <div className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-slate-900 animate-[progress_1s_ease-in-out_infinite]" />
        </div>
      )}
      {loading && !data ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="h-9 w-9 rounded-full bg-slate-200" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-1/3 rounded bg-slate-200" />
                <div className="h-2.5 w-1/5 rounded bg-slate-200/70" />
              </div>
              <div className="h-6 w-24 rounded bg-slate-200/70" />
              <div className="h-6 w-16 rounded bg-slate-200/70" />
            </div>
          ))}
        </div>
      ) : (data?.items.length ?? 0) === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Không có kênh nào khớp với bộ lọc hiện tại.
          </p>
          {activeFilterCount > 0 && (
            <button
              onClick={clearAllFilters}
              className="text-xs text-blue-600 hover:underline"
            >
              Xóa toàn bộ bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div
          className={`space-y-4 transition-opacity duration-150 ${
            loading ? "opacity-60 pointer-events-none" : "opacity-100"
          }`}
        >
          {groupedItems.map((group) => (
            <div key={group.key} className="space-y-2">
              {group.label && (
                <div className="flex items-center gap-2 px-1">
                  {group.online !== null && (
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        group.online ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                      title={group.online ? "Đang online" : "Ngoại tuyến"}
                    />
                  )}
                  <h2 className="text-sm font-semibold text-slate-900">
                    {group.label}
                  </h2>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 tabular-nums">
                    {group.items.length} kênh
                  </span>
                  {group.online !== null && (
                    <span className="text-[11px] text-slate-500">
                      ({group.online ? "Online" : "Ngoại tuyến"})
                    </span>
                  )}
                </div>
              )}

              {viewMode === "table" ? (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="py-2.5 px-3.5">
                            <button
                              onClick={() => toggleSort("title")}
                              title="Bấm để sắp xếp theo Kênh"
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>Kênh</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3">
                            <button
                              onClick={() => toggleSort("views28d")}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>View 28 ngày</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => toggleSort("24h")}
                              title="Bấm để sắp xếp theo 24H"
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>24H</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3">
                            <button
                              onClick={() => toggleSort("status")}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>Trạng thái</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3">
                            <button
                              onClick={() => toggleSort("monetization")}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>Kiếm tiền</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3">
                            <button
                              onClick={() => toggleSort("market")}
                              className="inline-flex items-center gap-1 hover:text-slate-900"
                            >
                              <span>Thị trường</span>
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {group.items.map((item) => (
                          <tr
                            key={item.id}
                            onClick={() => setActiveChannelId(item.id)}
                            className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center gap-3 min-w-[230px]">
                                {item.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={item.avatarUrl}
                                    alt={item.title}
                                    className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="h-9 w-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                    <YoutubeIcon className="h-4 w-4" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-900 truncate max-w-[200px]">
                                      {item.title}
                                    </span>
                                    {item.isRunningAds && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                                        Đang chạy ADS
                                      </span>
                                    )}
                                    {renderConnectionBadge(item)}
                                  </div>
                                  <p className="text-xs text-slate-500 tabular-nums">
                                    {formatCompactVi(item.subscriberCount)} sub •{" "}
                                    {item.cmsNetwork || "—"}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <Sparkline data={item.sparkline28d} />
                                <span className="text-xs font-semibold text-slate-800 tabular-nums">
                                  {formatCompactVi(item.views28d)}
                                </span>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              <p className="text-xs font-semibold text-slate-900 tabular-nums">
                                {formatCompactVi(item.latestDayViews)}
                              </p>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                {item.latestDayDate
                                  ? formatShortDate(item.latestDayDate)
                                  : "—"}
                              </p>
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${
                                  STATUS_BADGE_MAP[item.status] ??
                                  "bg-slate-100 text-slate-700 border-slate-200"
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${
                                  MONETIZATION_BADGE_MAP[
                                    item.monetizationStatus
                                  ] ?? "bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              >
                                {item.monetizationStatus}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                              {item.marketName ?? "—"}
                            </td>

                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                {pendingMode &&
                                  initialUser.role !== "viewer" &&
                                  (!item.managerId ||
                                    initialUser.role === "admin") && (
                                    <button
                                      onClick={(e) => handleClaim(e, item.id)}
                                      disabled={claimingId === item.id}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-medium hover:bg-emerald-700"
                                    >
                                      <UserCheck className="h-3 w-3" />
                                      <span>
                                        {claimingId === item.id
                                          ? "Đang nhận..."
                                          : "Nhận kênh"}
                                      </span>
                                    </button>
                                  )}
                                <a
                                  href={`https://www.youtube.com/channel/${item.youtubeChannelId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Mở kênh trên YouTube"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setActiveChannelId(item.id)}
                      className="bg-white rounded-xl border border-slate-200 p-4 hover:border-slate-300 hover:shadow-xs cursor-pointer transition-all flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.avatarUrl}
                                alt={item.title}
                                className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                <YoutubeIcon className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {formatCompactVi(item.subscriberCount)} sub •{" "}
                                {item.cmsNetwork || "—"}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-[11px] text-slate-500">
                              View 28 ngày
                            </p>
                            <p className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatCompactVi(item.views28d)}
                            </p>
                          </div>
                          <Sparkline data={item.sparkline28d} width={96} height={28} />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${
                              STATUS_BADGE_MAP[item.status] ??
                              "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.status}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${
                              MONETIZATION_BADGE_MAP[item.monetizationStatus] ??
                              "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.monetizationStatus}
                          </span>
                          {item.isRunningAds && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                              Đang chạy ADS
                            </span>
                          )}
                          {renderConnectionBadge(item)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                        <span className="truncate">
                          {item.marketName ?? "Chưa phân thị trường"}
                        </span>
                        <span className="tabular-nums font-medium text-slate-700">
                          24H: {formatCompactVi(item.latestDayViews)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {(data?.totalFiltered ?? 0) > 100 && (
        <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-2.5 text-xs">
          <span className="text-slate-500 tabular-nums">
            Trang {page} / {Math.ceil((data?.totalFiltered ?? 0) / 100)}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
            >
              Trước
            </button>
            <button
              disabled={page * 100 >= (data?.totalFiltered ?? 0)}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      )}

      <AddChannelModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSuccess={loadData}
        markets={data?.markets ?? []}
        managers={data?.managers ?? []}
        isManagerRole={initialUser.role === "manager"}
      />

      <OverviewChartModal
        open={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        filterQueryString={filterQueryString}
      />

      <ChannelDetailModal
        channelId={activeChannelId}
        userRole={initialUser.role}
        onClose={() => setActiveChannelId(null)}
        onUpdated={loadData}
      />
    </div>
  );
}
