export type ParsedTarget =
  | { type: "id"; value: string; raw: string }
  | { type: "handle"; value: string; raw: string }
  | { type: "videoId"; value: string; raw: string }
  | { type: "custom"; value: string; raw: string };

/**
 * Parse single or multi-line pasted YouTube channel/video links or IDs.
 */
export function parseYouTubeLinks(input: string): ParsedTarget[] {
  const lines = input
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const results: ParsedTarget[] = [];

  for (const raw of lines) {
    const parsed = parseSingleYouTubeInput(raw);
    if (!parsed) continue;
    const dedupeKey = `${parsed.type}:${parsed.value.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    results.push(parsed);
  }

  return results;
}

function parseSingleYouTubeInput(raw: string): ParsedTarget | null {
  // Raw Channel ID: UC...
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(raw)) {
    return { type: "id", value: raw, raw };
  }

  // Raw @handle
  if (/^@[a-zA-Z0-9._-]+$/.test(raw)) {
    return { type: "handle", value: raw.slice(1), raw };
  }

  let urlStr = raw;
  if (!/^https?:\/\//i.test(urlStr)) {
    urlStr = `https://${urlStr}`;
  }

  try {
    const url = new URL(urlStr);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const videoId = url.pathname.split("/").filter(Boolean)[0];
      if (videoId) return { type: "videoId", value: videoId, raw };
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "studio.youtube.com"
    ) {
      const segments = url.pathname.split("/").filter(Boolean);

      // /watch?v=VIDEO_ID
      const vParam = url.searchParams.get("v");
      if (vParam) {
        return { type: "videoId", value: vParam, raw };
      }

      // /shorts/VIDEO_ID or /live/VIDEO_ID
      if ((segments[0] === "shorts" || segments[0] === "live") && segments[1]) {
        return { type: "videoId", value: segments[1], raw };
      }

      // /channel/UC...
      if (segments[0] === "channel" && segments[1]) {
        return { type: "id", value: segments[1], raw };
      }

      // /@handle
      if (segments[0]?.startsWith("@")) {
        return { type: "handle", value: decodeURIComponent(segments[0].slice(1)), raw };
      }

      // /c/Name or /user/Name
      if ((segments[0] === "c" || segments[0] === "user") && segments[1]) {
        return { type: "custom", value: decodeURIComponent(segments[1]), raw };
      }

      // Legacy direct /customname
      if (segments.length === 1 && segments[0]) {
        return { type: "custom", value: decodeURIComponent(segments[0]), raw };
      }
    }
  } catch {
    // Not a valid URL; treat plain text as handle if plausible
    if (/^[a-zA-Z0-9._-]{3,}$/.test(raw)) {
      return { type: "handle", value: raw, raw };
    }
  }

  return null;
}
