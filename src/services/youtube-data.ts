import type { ParsedTarget } from "@/lib/youtube-parser";

const YT_DATA_BASE = "https://www.googleapis.com/youtube/v3";

export interface ResolvedYouTubeChannel {
  youtubeChannelId: string;
  title: string;
  avatarUrl: string | null;
  customUrl: string | null;
  subscriberCount: number;
  subscriberCountHidden: boolean;
  videoCount: number;
  totalViews: number;
  uploadsPlaylistId: string | null;
}

export interface FetchedYouTubeVideo {
  youtubeVideoId: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  durationSec: number;
}

function getApiKey(): string {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    throw new Error("YOUTUBE_API_KEY is not configured");
  }
  return key;
}

interface YTChannelItem {
  id: string;
  snippet?: {
    title?: string;
    customUrl?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    videoCount?: string;
    viewCount?: string;
  };
  contentDetails?: {
    relatedPlaylists?: {
      uploads?: string;
    };
  };
}

function mapYTChannel(item: YTChannelItem): ResolvedYouTubeChannel {
  return {
    youtubeChannelId: item.id,
    title: item.snippet?.title ?? "Kênh YouTube",
    avatarUrl:
      item.snippet?.thumbnails?.medium?.url ??
      item.snippet?.thumbnails?.default?.url ??
      item.snippet?.thumbnails?.high?.url ??
      null,
    customUrl: item.snippet?.customUrl ?? null,
    subscriberCount: Number(item.statistics?.subscriberCount ?? 0),
    subscriberCountHidden: item.statistics?.hiddenSubscriberCount === true || item.statistics?.subscriberCount === undefined,
    videoCount: Number(item.statistics?.videoCount ?? 0),
    totalViews: Number(item.statistics?.viewCount ?? 0),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads ?? null,
  };
}

async function fetchChannelsByQuery(params: URLSearchParams): Promise<ResolvedYouTubeChannel[]> {
  params.set("part", "snippet,statistics,contentDetails");
  params.set("key", getApiKey());
  const res = await fetch(`${YT_DATA_BASE}/channels?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouTube Data API error (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { items?: YTChannelItem[] };
  return (data.items ?? []).map(mapYTChannel);
}

/**
 * Batch-resolve parsed URLs/handles/video IDs into YouTube channel metadata.
 */
export async function resolveYouTubeChannels(targets: ParsedTarget[]): Promise<{
  resolved: ResolvedYouTubeChannel[];
  failed: { raw: string; reason: string }[];
}> {
  const resolvedMap = new Map<string, ResolvedYouTubeChannel>();
  const failed: { raw: string; reason: string }[] = [];

  const directIds: ParsedTarget[] = [];
  const videoTargets: ParsedTarget[] = [];
  const handleTargets: ParsedTarget[] = [];
  const customTargets: ParsedTarget[] = [];

  for (const t of targets) {
    if (t.type === "id") directIds.push(t);
    else if (t.type === "videoId") videoTargets.push(t);
    else if (t.type === "handle") handleTargets.push(t);
    else customTargets.push(t);
  }

  // 1. Resolve video IDs -> channel IDs in batches of 50
  const resolvedIdsFromVideos: string[] = [];
  for (let i = 0; i < videoTargets.length; i += 50) {
    const chunk = videoTargets.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "snippet",
      id: chunk.map((c) => c.value).join(","),
      key: getApiKey(),
    });
    const res = await fetch(`${YT_DATA_BASE}/videos?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        items?: { id: string; snippet?: { channelId?: string } }[];
      };
      const foundVideoIds = new Set<string>();
      for (const item of data.items ?? []) {
        foundVideoIds.add(item.id);
        if (item.snippet?.channelId) {
          resolvedIdsFromVideos.push(item.snippet.channelId);
        }
      }
      for (const c of chunk) {
        if (!foundVideoIds.has(c.value)) {
          failed.push({ raw: c.raw, reason: "Không tìm thấy video" });
        }
      }
    }
  }

  // 2. Batch-fetch all channel IDs (up to 50 per request)
  const allChannelIds = Array.from(
    new Set([...directIds.map((d) => d.value), ...resolvedIdsFromVideos])
  );
  for (let i = 0; i < allChannelIds.length; i += 50) {
    const chunk = allChannelIds.slice(i, i + 50);
    const channels = await fetchChannelsByQuery(
      new URLSearchParams({ id: chunk.join(",") })
    );
    const foundIds = new Set(channels.map((c) => c.youtubeChannelId));
    for (const ch of channels) {
      resolvedMap.set(ch.youtubeChannelId, ch);
    }
    for (const id of chunk) {
      if (!foundIds.has(id)) {
        failed.push({ raw: id, reason: "Channel ID không tồn tại trên YouTube" });
      }
    }
  }

  // 3. Resolve @handles (1 unit per handle)
  for (const h of handleTargets) {
    try {
      const channels = await fetchChannelsByQuery(
        new URLSearchParams({ forHandle: `@${h.value}` })
      );
      if (channels[0]) {
        resolvedMap.set(channels[0].youtubeChannelId, channels[0]);
      } else {
        failed.push({ raw: h.raw, reason: "Không tìm thấy kênh từ @handle" });
      }
    } catch (err) {
      failed.push({
        raw: h.raw,
        reason: err instanceof Error ? err.message : "Lỗi tra cứu @handle",
      });
    }
  }

  // 4. Resolve legacy /c/ or /user/ names (try forUsername then search fallback)
  for (const c of customTargets) {
    try {
      let channels = await fetchChannelsByQuery(
        new URLSearchParams({ forUsername: c.value })
      );
      if (channels.length === 0) {
        channels = await fetchChannelsByQuery(
          new URLSearchParams({ forHandle: `@${c.value}` })
        );
      }
      if (channels[0]) {
        resolvedMap.set(channels[0].youtubeChannelId, channels[0]);
      } else {
        failed.push({ raw: c.raw, reason: "Không phân giải được link /c/ hoặc tên cũ" });
      }
    } catch (err) {
      failed.push({
        raw: c.raw,
        reason: err instanceof Error ? err.message : "Lỗi tra cứu custom URL",
      });
    }
  }

  return {
    resolved: Array.from(resolvedMap.values()),
    failed,
  };
}

export async function fetchChannelsBatchByIds(
  channelIds: string[]
): Promise<ResolvedYouTubeChannel[]> {
  const results: ResolvedYouTubeChannel[] = [];
  for (let i = 0; i < channelIds.length; i += 50) {
    const chunk = channelIds.slice(i, i + 50);
    const items = await fetchChannelsByQuery(
      new URLSearchParams({ id: chunk.join(",") })
    );
    results.push(...items);
  }
  return results;
}

function parseIsoDuration(iso: string | undefined): number {
  if (!iso) return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  return hours * 3600 + mins * 60 + secs;
}

export async function fetchLatestVideosForChannel(
  uploadsPlaylistId: string | null,
  youtubeChannelId: string,
  maxResults = 50
): Promise<FetchedYouTubeVideo[]> {
  let playlistId = uploadsPlaylistId;
  if (!playlistId) {
    const [ch] = await fetchChannelsByQuery(
      new URLSearchParams({ id: youtubeChannelId })
    );
    playlistId = ch?.uploadsPlaylistId ?? null;
  }
  if (!playlistId) return [];

  const plParams = new URLSearchParams({
    part: "contentDetails",
    playlistId,
    maxResults: String(Math.min(maxResults, 50)),
    key: getApiKey(),
  });
  const plRes = await fetch(`${YT_DATA_BASE}/playlistItems?${plParams.toString()}`, {
    cache: "no-store",
  });
  if (!plRes.ok) throw new Error(`Không tải được danh sách video (${plRes.status}).`);
  const plData = (await plRes.json()) as {
    items?: { contentDetails?: { videoId?: string } }[];
  };

  const videoIds = (plData.items ?? [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) return [];

  const vParams = new URLSearchParams({
    part: "snippet,statistics,contentDetails",
    id: videoIds.join(","),
    key: getApiKey(),
  });
  const vRes = await fetch(`${YT_DATA_BASE}/videos?${vParams.toString()}`, {
    cache: "no-store",
  });
  if (!vRes.ok) throw new Error(`Không tải được thống kê video (${vRes.status}).`);
  const vData = (await vRes.json()) as {
    items?: {
      id: string;
      snippet?: {
        title?: string;
        publishedAt?: string;
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
      statistics?: {
        viewCount?: string;
        likeCount?: string;
        commentCount?: string;
      };
      contentDetails?: {
        duration?: string;
      };
    }[];
  };

  return (vData.items ?? []).map((v) => ({
    youtubeVideoId: v.id,
    title: v.snippet?.title ?? "Untitled Video",
    thumbnailUrl:
      v.snippet?.thumbnails?.medium?.url ??
      v.snippet?.thumbnails?.high?.url ??
      v.snippet?.thumbnails?.default?.url ??
      null,
    publishedAt: v.snippet?.publishedAt ?? new Date().toISOString(),
    viewCount: Number(v.statistics?.viewCount ?? 0),
    likeCount: Number(v.statistics?.likeCount ?? 0),
    commentCount: Number(v.statistics?.commentCount ?? 0),
    durationSec: parseIsoDuration(v.contentDetails?.duration),
  }));
}
