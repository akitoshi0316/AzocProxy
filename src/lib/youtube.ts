// Browser-safe YouTube helpers: video ID parsing, media URL wrapping and
// formatting. Media is always routed through /public/yt-media so the user's
// browser never contacts Google or relay domains directly.
import { encodeTarget } from "@/lib/proxy-rewrite";

export const YT_MEDIA_PATH = "/public/yt-media";
// Hostname suffixes of the relay servers whose media we are willing to relay.
export const MEDIA_HOST_SUFFIXES = ["piped.private.coffee", "kavin.rocks", "adminforge.de"];

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isVideoId(v: string): boolean {
  return ID_RE.test(v);
}

export function extractVideoId(input: string): string | null {
  const raw = input.trim();
  if (isVideoId(raw)) return null; // a bare 11-char word is ambiguous; treat as search
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
  }
  return id && isVideoId(id) ? id : null;
}

export function isAllowedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return MEDIA_HOST_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
}

export function mediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || !isAllowedMediaHost(u.hostname)) return "";
    return `${YT_MEDIA_PATH}?u=${encodeTarget(u.toString())}`;
  } catch {
    return "";
  }
}

export function formatDuration(sec: number): string {
  if (!sec || sec < 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

export function formatCount(n: number): string {
  if (!n || n < 0) return "0";
  if (n >= 1e8) return `${(n / 1e8).toFixed(n >= 1e9 ? 0 : 1).replace(/\.0$/, "")}億`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, "")}万`;
  return n.toLocaleString("ja-JP");
}
