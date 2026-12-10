"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  RefreshCw,
  ExternalLink,
  MessageSquare,
  Trash2,
  MoreVertical,
  Loader2,
} from "lucide-react";
import { YoutubeIcon } from "./YoutubeIcon";
import { AnalyticsTab } from "./channel-detail/AnalyticsTab";
import { VideosTab } from "./channel-detail/VideosTab";
import {
  AuditLogsTab,
  CommentsTab,
  InfoTab,
  LiveSetupTab,
  ResourcesTab,
  TasksTab,
  type ChannelInfoDetail,
} from "./channel-detail/WorkspaceTabs";

interface ChannelDetailModalProps {
  channelId: string | null;
  userRole: "admin" | "manager" | "viewer";
  onClose: () => void;
  onUpdated: () => void;
}

type TabId =
  | "analytics"
  | "videos"
  | "info"
  | "tasks"
  | "resources"
  | "live"
  | "comments"
  | "history";

interface DetailPayload {
  channel: ChannelInfoDetail & {
    avatarUrl: string | null;
    googleConnectionStatus: string;
    googleEmail: string | null;
    refreshTokenExpiresAt: string | null;
  };
  markets: { id: string; name: string }[];
  users: { id: string; fullName: string }[];
  canEdit: boolean;
}

export function ChannelDetailModal(props: ChannelDetailModalProps) {
  if (!props.channelId) return null;
  return (
    <ChannelDetailInner
      key={props.channelId}
      channelId={props.channelId}
      userRole={props.userRole}
      onClose={props.onClose}
      onUpdated={props.onUpdated}
    />
  );
}

function ChannelDetailInner({
  channelId,
  userRole,
  onClose,
  onUpdated,
}: {
  channelId: string;
  userRole: "admin" | "manager" | "viewer";
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("analytics");
  const [reloadTick, setReloadTick] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [detail, setDetail] = useState<DetailPayload | null>(null);

  // Re-fetch silently (keeps current content on screen, no flicker)
  const loadDetail = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}`, {
          signal: controller.signal,
        });
        if (res.ok) setDetail((await res.json()) as DetailPayload);
      } catch {
        // aborted
      }
    })();
    return () => controller.abort();
  }, [channelId, reloadTick]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMsg("Đang tải số liệu...");
    try {
      const res = await fetch(`/api/channels/${channelId}/sync`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        setSyncMsg(json.message ?? "Đã cập nhật xong");
        loadDetail();
        onUpdated();
      } else {
        setSyncMsg(json.error ?? "Cập nhật thất bại");
      }
    } catch {
      setSyncMsg("Lỗi kết nối khi cập nhật");
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Bạn chắc chắn muốn xóa bản ghi kênh này khỏi hệ thống?")) return;
    const res = await fetch(`/api/channels/${channelId}`, { method: "DELETE" });
    if (res.ok) {
      onUpdated();
      onClose();
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: "analytics", label: "Analytics" },
    { id: "videos", label: "Video" },
    { id: "info", label: "Thông tin" },
    { id: "tasks", label: "Công việc" },
    { id: "resources", label: "Tài nguyên & Thư mục" },
    { id: "live", label: "Live Setup" },
    { id: "comments", label: "Thảo luận" },
    { id: "history", label: "Lịch sử" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-slate-50 w-full max-w-5xl h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="bg-white border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {detail?.channel?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={detail.channel.avatarUrl}
                alt={detail.channel.title}
                className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <YoutubeIcon className="h-5 w-5" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {detail?.channel?.title ?? "Đang tải kênh..."}
                </h2>
                {detail?.channel?.youtubeChannelId && (
                  <a
                    href={`https://www.youtube.com/channel/${detail.channel.youtubeChannelId}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Mở kênh trên YouTube"
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
              {syncMsg && (
                <p className="text-[11px] text-blue-600 font-medium">{syncMsg}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("comments")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mở thảo luận</span>
            </button>

            {detail?.canEdit && (
              <button
                onClick={handleSync}
                disabled={syncing}
                title="Cập nhật số liệu kênh từ YouTube"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                <span>{syncing ? "Đang tải số liệu..." : "Cập nhật"}</span>
              </button>
            )}

            {userRole === "admin" && (
              <div className="relative">
                <button
                  onClick={() => setMenuOpen((o) => !o)}
                  title="Thao tác bản ghi"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-1 w-44 rounded-lg border border-slate-200 bg-white shadow-lg py-1 z-20">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        handleDelete();
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa bản ghi kênh</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="bg-white border-b border-slate-200 px-5 flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeTab === t.id
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Analytics & Video only need the channel id -> start loading them
              immediately, in parallel with the channel detail request. */}
          {activeTab === "analytics" && (
            <AnalyticsTab
              channelId={channelId}
              canEdit={detail?.canEdit ?? false}
              refreshKey={reloadTick}
              onRefreshParent={() => {
                loadDetail();
                onUpdated();
              }}
            />
          )}
          {activeTab === "videos" && (
            <VideosTab channelId={channelId} refreshKey={reloadTick} />
          )}
          {activeTab !== "analytics" && activeTab !== "videos" && !detail?.channel ? (
            <div className="h-64 flex items-center justify-center text-slate-500 gap-2 text-sm">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Đang tải chi tiết kênh...</span>
            </div>
          ) : detail?.channel ? (
            <>
              {activeTab === "info" && (
                <InfoTab
                  channel={detail.channel}
                  markets={detail.markets}
                  users={detail.users}
                  canEdit={detail.canEdit}
                  onSaved={() => {
                    loadDetail();
                    onUpdated();
                  }}
                />
              )}
              {activeTab === "tasks" && (
                <TasksTab
                  channelId={detail.channel.id}
                  users={detail.users}
                  canEdit={detail.canEdit}
                />
              )}
              {activeTab === "resources" && (
                <ResourcesTab
                  channelId={detail.channel.id}
                  canEdit={detail.canEdit}
                />
              )}
              {activeTab === "live" && (
                <LiveSetupTab
                  channelId={detail.channel.id}
                  canEdit={detail.canEdit}
                />
              )}
              {activeTab === "comments" && (
                <CommentsTab
                  channelId={detail.channel.id}
                  canComment={userRole !== "viewer"}
                />
              )}
              {activeTab === "history" && (
                <AuditLogsTab channelId={detail.channel.id} />
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
