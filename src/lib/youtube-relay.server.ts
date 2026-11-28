import { isAllowedMediaHost } from "@/lib/youtube";

export const VIDEO_RELAYS = [
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
];

export type RelayStream = { url: string; quality: string; mimeType: string; videoOnly: boolean };
export type RelayItem = {
  url?: string; type?: string; title?: string; thumbnail?: string; uploaderName?: string;
  uploaderAvatar?: string; duration?: number; views?: number; uploadedDate?: string;
};
export type RelayVideo = {
  title: string; description: string; uploader: string; uploaderAvatar: string;
  uploaderSubscriberCount: number; uploaderVerified: boolean; thumbnailUrl: string;
  views: number; likes: number; uploadDate: string; duration: number;
  videoStreams: RelayStream[]; relatedStreams: RelayItem[];
};

// Never follow a redirect outside the allow-list, even for a signed media URL.
export async function fetchRelayMedia(target: URL, headers: HeadersInit, signal: AbortSignal): Promise<Response> {
  let current = target;
  for (let hop = 0; hop <= 4; hop++) {
    if (current.protocol !== "https:" || current.port || current.username || current.password || !isAllowedMediaHost(current.hostname)) {
      throw new Error("Disallowed media destination");
    }
    const response = await fetch(current, { headers, redirect: "manual", signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) throw new Error("Missing media redirect");
    current = new URL(location, current);
  }
  throw new Error("Too many media redirects");
}

function playableStreams(video: RelayVideo): RelayStream[] {
  return (video.videoStreams ?? []).filter((s) =>
    !s.videoOnly && s.mimeType?.startsWith("video/mp4") && /^\d+p/.test(s.quality),
  ).sort((a, b) => parseInt(b.quality) - parseInt(a.quality));
}

// A healthy search/metadata API does not imply a healthy video-byte relay.
// Probe the actual media, then refresh stale signed URLs or try another relay.
export async function resolveRelayVideo(id: string, refresh = false) {
  let fallback: RelayVideo | null = null;
  let forbidden = false;
  const deadline = AbortSignal.timeout(20_000);
  for (const base of VIDEO_RELAYS) {
    for (const fresh of refresh ? [true] : [false, true]) {
      if (deadline.aborted) break;
      const signal = AbortSignal.any([deadline, AbortSignal.timeout(5_000)]);
      try {
        const path = `${base}/streams/${id}${fresh ? `?refresh=${Date.now()}` : ""}`;
        const response = await fetch(path, {
          headers: { accept: "application/json", "user-agent": "Mozilla/5.0 OzaProxy", ...(fresh ? { "cache-control": "no-cache" } : {}) },
          redirect: "manual", signal,
        });
        if (!response.ok) {
          console.warn("OzaTube metadata unavailable", new URL(base).hostname, response.status);
          await response.body?.cancel();
          break; // refreshing an unavailable API does not help
        }
        const video = await response.json() as RelayVideo;
        if (typeof video.title !== "string") break;
        fallback ??= video;
        const candidates = playableStreams(video);
        // Bounded probes: don't multiply requests across every available quality.
        for (const stream of candidates.slice(0, 2)) {
          try {
            const media = await fetchRelayMedia(new URL(stream.url), {
              range: "bytes=0-1023", "user-agent": "Mozilla/5.0 OzaProxy",
            }, signal);
            const playable = (media.status === 200 || media.status === 206) &&
              (media.headers.get("content-type") ?? "").startsWith("video/");
            forbidden ||= media.status === 403;
            console.info("OzaTube media probe", new URL(stream.url).hostname, media.status);
            await media.body?.cancel();
            if (playable) return { video, streams: [stream, ...candidates.filter((s) => s !== stream)], error: null };
          } catch { /* try the next candidate within the shared deadline */ }
        }
      } catch { /* another approved relay may still be available */ }
    }
  }
  return {
    video: fallback,
    streams: [] as RelayStream[],
    error: forbidden
      ? "中継先が動画の配信を拒否しています（403）。時間をおいて再試行してください。"
      : "現在、利用可能な動画中継先がありません。時間をおいて再試行してください。",
  };
}