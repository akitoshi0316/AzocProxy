import { createFileRoute } from "@tanstack/react-router";
import { decodeTarget } from "@/lib/proxy-rewrite";
import { isAllowedMediaHost } from "@/lib/youtube";
import { clientKey, checkGuard, guardResponse, recordOutcome } from "@/lib/proxy-guard";

// Relays video/image bytes from allow-listed relay hosts only (never an open
// proxy), forwarding Range so the player can seek.
async function handle(request: Request) {
  const key = `yt:${clientKey(request)}`;
  const verdict = checkGuard(key);
  if (!verdict.allowed) return guardResponse(verdict.retryAfter ?? 300);
  const encoded = new URL(request.url).searchParams.get("u");
  let target: URL;
  try {
    if (!encoded || encoded.length > 65536) throw new Error();
    target = new URL(decodeTarget(encoded));
    if (target.protocol !== "https:" || !isAllowedMediaHost(target.hostname) || target.port || target.username || target.password) throw new Error();
  } catch {
    return new Response("Invalid media url", { status: 400 });
  }
  const headers: Record<string, string> = { "user-agent": "Mozilla/5.0 OzaProxy" };
  const range = request.headers.get("range");
  if (range && /^bytes=\d*-\d*$/.test(range)) headers["range"] = range;
  let res: Response;
  try {
    const { fetchRelayMedia } = await import("@/lib/youtube-relay.server");
    res = await fetchRelayMedia(target, headers, AbortSignal.timeout(30000));
  } catch {
    recordOutcome(key, 502);
    return new Response("Media fetch failed", { status: 502 });
  }
  recordOutcome(key, res.status === 416 ? 200 : res.status);
  const type = res.headers.get("content-type") ?? "application/octet-stream";
  if (!/^(video|audio|image)\//.test(type) && res.ok) {
    await res.body?.cancel();
    return new Response("Unsupported media", { status: 415 });
  }
  const out = new Headers({
    "content-type": type,
    "accept-ranges": "bytes",
    "cache-control": type.startsWith("image/") ? "public, max-age=86400" : "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "sandbox; default-src 'none'",
  });
  for (const h of ["content-length", "content-range"]) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers: out });
}

export const Route = createFileRoute("/public/yt-media")({
  server: { handlers: { GET: ({ request }) => handle(request) } },
});
