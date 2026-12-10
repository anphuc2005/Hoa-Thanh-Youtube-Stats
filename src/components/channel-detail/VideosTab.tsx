"use client";

import React, { useEffect, useState } from "react";
import { Play, ExternalLink, Eye, Calendar, Loader2, X } from "lucide-react";
import { formatCompactVi, formatFullDate } from "@/lib/utils";

interface VideoItem {
  id: string;
  youtubeVideoId: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
}

export function VideosTab({
  channelId,
  refreshKey = 0,
}: {
  channelId: string;
  refreshKey?: number;
}) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [playingVideo, setPlayingVideo] = useState<VideoItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/channels/${channelId}/videos`, {
          signal: controller.signal,
        });
        const json = await res.json();
        setVideos(json.videos ?? []);
        setLoading(false);
      } catch {
        // aborted
      }
    })();
    return () => controller.abort();
  }, [channelId, refreshKey]);

  if (loading) {
    return (
      <div className="h-56 flex items-center justify-center text-slate-500 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Đang tải danh sách video...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">
          Video mới nhất ({videos.length} video)
        </h3>
        <span className="text-xs text-slate-500">
          Tối đa 50 video gần nhất từ YouTube Data API
        </span>
      </div>

      {videos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          Chưa có video nào được đồng bộ. Hãy bấm nút <strong>Cập nhật</strong> ở góc trên để tải danh sách video mới nhất.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {videos.map((v) => (
            <div
              key={v.id}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
            >
              <div>
                <div className="relative aspect-video bg-slate-100">
                  {v.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.thumbnailUrl}
                      alt={v.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    onClick={() => setPlayingVideo(v)}
                    title="Phát video"
                    className="absolute inset-0 flex items-center justify-center bg-slate-900/20 hover:bg-slate-900/40 transition-colors group"
                  >
                    <span className="h-10 w-10 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                      <Play className="h-4 w-4 ml-0.5 fill-current" />
                    </span>
                  </button>
                </div>
                <div className="p-3">
                  <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                    {v.title}
                  </p>
                </div>
              </div>

              <div className="px-3 pb-3 pt-1 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100">
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" />
                    {formatCompactVi(v.viewCount)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatFullDate(v.publishedAt)}
                  </span>
                </div>
                <a
                  href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Mở trên YouTube"
                  className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {playingVideo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/75">
          <div className="bg-black rounded-xl overflow-hidden w-full max-w-3xl shadow-2xl">
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white">
              <p className="text-xs font-medium truncate pr-4">
                {playingVideo.title}
              </p>
              <button
                onClick={() => setPlayingVideo(null)}
                className="p-1 rounded hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video">
              <iframe
                src={`https://www.youtube.com/embed/${playingVideo.youtubeVideoId}?autoplay=1`}
                title={playingVideo.title}
                className="w-full h-full"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
