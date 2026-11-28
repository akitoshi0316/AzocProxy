import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { isVideoId, mediaUrl } from "@/lib/youtube";
import { clientKey, checkGuard, recordOutcome } from "@/lib/proxy-guard";

// Piped API relays, tried in order; the first healthy one wins.
const INSTANCES = [
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
];

async function piped<T>(path: string): Promise<T> {
  let last = "no relay available";
  for (const base of INSTANCES) {
    try {
      const r = await fetch(base + path, {
        headers: { accept: "application/json", "user-agent": "Mozilla/5.0 OzaProxy" },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) { last = `HTTP ${r.status}`; continue; }
      const text = await r.text();
      if (!text.startsWith("{") && !text.startsWith("[")) { last = "bad response"; continue; }
      return JSON.parse(text) as T;
    } catch (e) {
      last = (e as Error).message;
    }
  }
  throw new Error(`動画サーバーに接続できませんでした (${last})`);
}

export type VideoCard = {
  id: string; title: string; thumbnail: string; author: string; authorAvatar: string;
  duration: number; views: number; uploaded: string;
};
type PipedItem = {
  url?: string; type?: string; title?: string; thumbnail?: string; uploaderName?: string;
  uploaderAvatar?: string; duration?: number; views?: number; uploadedDate?: string;
};

function toCard(i: PipedItem): VideoCard | null {
  const id = i.url?.match(/v=([A-Za-z0-9_-]{11})/)?.[1];
  if (!id || (i.type && i.type !== "stream")) return null;
  return {
    id, title: i.title ?? "", thumbnail: mediaUrl(i.thumbnail), author: i.uploaderName ?? "",
    authorAvatar: mediaUrl(i.uploaderAvatar), duration: i.duration ?? 0, views: i.views ?? 0,
    uploaded: i.uploadedDate ?? "",
  };
}

export const getVideo = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string; refresh?: boolean }) => {
    if (!isVideoId(d.id)) throw new Error("Invalid video id");
    return { id: d.id, refresh: d.refresh === true };
  })
  .handler(async ({ data }) => {
    const key = `yt:${clientKey(getRequest())}`;
    const verdict = checkGuard(key);
    if (!verdict.allowed) throw new Error("安全のため一時停止しています。しばらく待って再試行してください。");
    const { resolveRelayVideo } = await import("@/lib/youtube-relay.server");
    const result = await resolveRelayVideo(data.id, data.refresh);
    if (result.error) recordOutcome(key, 502);
    const v = result.video;
    const streams = result.streams
      .map((s) => ({ quality: s.quality, url: mediaUrl(s.url) }))
      .filter((s) => s.url);
    // Strip HTML from description but keep line breaks.
    const description = (v?.description ?? "")
      .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return {
      id: data.id, title: v?.title ?? "動画情報を取得できませんでした", description, author: v?.uploader ?? "",
      authorAvatar: mediaUrl(v?.uploaderAvatar), subscribers: v?.uploaderSubscriberCount ?? 0,
      verified: !!v?.uploaderVerified, poster: mediaUrl(v?.thumbnailUrl), views: v?.views ?? 0,
      likes: v?.likes ?? 0, uploadDate: v?.uploadDate ?? "", duration: v?.duration ?? 0, streams,
      playbackError: result.error,
      related: (v?.relatedStreams ?? []).map(toCard).filter((c): c is VideoCard => !!c),
    };
  });

export type YtComment = {
  id: string; author: string; avatar: string; text: string; time: string;
  likes: number; replies: number; pinned: boolean; hearted: boolean;
};

export const getComments = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string; next?: string }) => {
    if (!isVideoId(d.id)) throw new Error("Invalid video id");
    if (d.next && d.next.length > 4000) throw new Error("Invalid page");
    return d;
  })
  .handler(async ({ data }) => {
    const path = data.next
      ? `/nextpage/comments/${data.id}?nextpage=${encodeURIComponent(data.next)}`
      : `/comments/${data.id}`;
    const r = await piped<{
      comments?: { commentId: string; author: string; thumbnail: string | null; commentText: string;
        commentedTime: string; likeCount: number; replyCount: number; pinned: boolean; hearted: boolean }[];
      nextpage?: string | null; commentCount?: number; disabled?: boolean;
    }>(path);
    const comments: YtComment[] = (r.comments ?? []).map((c) => ({
      id: c.commentId, author: c.author, avatar: mediaUrl(c.thumbnail),
      text: (c.commentText ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"'),
      time: c.commentedTime, likes: c.likeCount ?? 0, replies: c.replyCount ?? 0,
      pinned: !!c.pinned, hearted: !!c.hearted,
    }));
    return { comments, next: r.nextpage ?? null, count: r.commentCount ?? -1, disabled: !!r.disabled };
  });

export const searchVideos = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => {
    const q = String(d.q ?? "").trim().slice(0, 200);
    if (!q) throw new Error("Empty query");
    return { q };
  })
  .handler(async ({ data }) => {
    const r = await piped<{ items?: PipedItem[] }>(`/search?q=${encodeURIComponent(data.q)}&filter=videos`);
    return (r.items ?? []).map(toCard).filter((c): c is VideoCard => !!c);
  });
