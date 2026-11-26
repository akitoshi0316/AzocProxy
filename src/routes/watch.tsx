import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ThumbsUp, Heart, Pin, BadgeCheck } from "lucide-react";
import { YtHeader } from "@/components/yt/YtHeader";
import { getVideo, getComments, type YtComment } from "@/lib/youtube.functions";
import { formatCount, formatDuration, isVideoId } from "@/lib/youtube";

export const Route = createFileRoute("/watch")({
  validateSearch: (s: Record<string, unknown>) => ({ v: typeof s["v"] === "string" ? s["v"] : "" }),
  loaderDeps: ({ search }) => ({ v: search.v }),
  loader: ({ deps }) => {
    if (!isVideoId(deps.v)) throw new Error("動画IDが正しくありません");
    return getVideo({ data: { id: deps.v } });
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.title} — AzocProxy` : "動画を再生 — AzocProxy" },
      { name: "description", content: "AzocProxy経由で動画とコメントを視聴します。" },
      { property: "og:title", content: loaderData?.title ?? "動画を再生 — AzocProxy" },
      { property: "og:description", content: "AzocProxy経由で動画とコメントを視聴します。" },
      { property: "og:type", content: "video.other" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }) => (
    <div className="min-h-screen bg-yt-bg text-yt-text"><YtHeader /><p className="p-8 text-center text-yt-muted">{(error as Error).message}</p></div>
  ),
  component: Watch,
});

function Watch() {
  const video = Route.useLoaderData();
  const [quality, setQuality] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setQuality(0); setExpanded(false); }, [video.id]);
  const src = video.streams[quality]?.url ?? "";
  return (
    <div className="min-h-screen bg-yt-bg text-yt-text">
      <YtHeader />
      <main className="mx-auto flex max-w-[1700px] flex-col gap-6 px-4 pb-10 pt-4 lg:flex-row lg:px-6">
        <section className="min-w-0 flex-1">
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-yt-surface">
            {src ? (
              <video key={src} src={src} poster={video.poster || undefined} controls autoPlay playsInline className="h-full w-full bg-yt-bg" />
            ) : (
              <p className="flex h-full items-center justify-center text-yt-muted">この動画は再生できません</p>
            )}
          </div>
          <h1 className="mt-3 text-xl font-bold leading-7">{video.title}</h1>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {video.authorAvatar && <img src={video.authorAvatar} alt="" className="h-10 w-10 rounded-full" />}
              <div>
                <p className="flex items-center gap-1 font-medium">{video.author}{video.verified && <BadgeCheck className="h-4 w-4 text-yt-muted" />}</p>
                <p className="text-xs text-yt-muted">チャンネル登録者数 {formatCount(video.subscribers)}人</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex h-9 items-center gap-2 rounded-full bg-yt-surface px-4 text-sm font-medium"><ThumbsUp className="h-4 w-4" />{formatCount(video.likes)}</span>
              {video.streams.length > 1 && (
                <select value={quality} onChange={(e) => setQuality(Number(e.target.value))} aria-label="画質" className="h-9 rounded-full bg-yt-surface px-3 text-sm outline-none hover:bg-yt-hover">
                  {video.streams.map((s, i) => <option key={s.quality} value={i}>{s.quality}</option>)}
                </select>
              )}
            </div>
          </div>
          <button onClick={() => setExpanded((x) => !x)} className="mt-3 block w-full rounded-xl bg-yt-surface p-3 text-left text-sm hover:bg-yt-hover">
            <p className="font-medium">{formatCount(video.views)} 回視聴 {video.uploadDate.slice(0, 10)}</p>
            <p className={`mt-1 whitespace-pre-wrap break-words ${expanded ? "" : "line-clamp-2"}`}>{video.description}</p>
            <p className="mt-1 font-medium">{expanded ? "一部を表示" : "もっと見る"}</p>
          </button>
          <Comments id={video.id} />
        </section>
        <aside className="w-full shrink-0 space-y-2 lg:w-[400px]">
          {video.related.map((r) => (
            <Link key={r.id} to="/watch" search={{ v: r.id }} className="flex gap-2">
              <div className="relative aspect-video w-[168px] shrink-0 overflow-hidden rounded-lg bg-yt-surface">
                {r.thumbnail && <img src={r.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />}
                {r.duration > 0 && <span className="absolute bottom-1 right-1 rounded bg-yt-bg/80 px-1 text-xs font-medium">{formatDuration(r.duration)}</span>}
              </div>
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-medium leading-5">{r.title}</p>
                <p className="mt-1 text-xs text-yt-muted">{r.author}</p>
                <p className="text-xs text-yt-muted">{formatCount(r.views)} 回視聴 • {r.uploaded}</p>
              </div>
            </Link>
          ))}
        </aside>
      </main>
    </div>
  );
}

function Comments({ id }: { id: string }) {
  const [items, setItems] = useState<YtComment[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [count, setCount] = useState(-1);
  const [state, setState] = useState<"loading" | "idle" | "error" | "disabled">("loading");
  const load = async (page?: string) => {
    setState("loading");
    try {
      const r = await getComments({ data: page ? { id, next: page } : { id } });
      if (r.disabled) return setState("disabled");
      setItems((prev) => (page ? [...prev, ...r.comments] : r.comments));
      setNext(r.next);
      if (!page) setCount(r.count);
      setState("idle");
    } catch {
      setState("error");
    }
  };
  useEffect(() => { setItems([]); setNext(null); void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="mt-6">
      <h2 className="text-xl font-bold">{count >= 0 ? `${formatCount(count)} 件のコメント` : "コメント"}</h2>
      <ul className="mt-6 space-y-5">
        {items.map((c) => (
          <li key={c.id} className="flex gap-3">
            {c.avatar ? <img src={c.avatar} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-full" /> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-yt-surface text-sm">{c.author.replace("@", "").slice(0, 1)}</div>}
            <div className="min-w-0">
              {c.pinned && <p className="flex items-center gap-1 text-xs text-yt-muted"><Pin className="h-3 w-3" />固定済み</p>}
              <p className="text-xs"><span className="font-medium">{c.author}</span> <span className="text-yt-muted">{c.time}</span></p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.text}</p>
              <p className="mt-1 flex items-center gap-3 text-xs text-yt-muted">
                <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" />{c.likes > 0 ? formatCount(c.likes) : ""}</span>
                {c.hearted && <Heart className="h-3.5 w-3.5 fill-yt-red text-yt-red" />}
                {c.replies > 0 && <span className="font-medium text-ring">返信 {c.replies} 件</span>}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {state === "loading" && <p className="mt-4 text-sm text-yt-muted">読み込み中…</p>}
      {state === "error" && <button onClick={() => load(next ?? undefined)} className="mt-4 text-sm text-ring">コメントを読み込めませんでした。再試行</button>}
      {state === "disabled" && <p className="mt-4 text-sm text-yt-muted">コメントはオフになっています</p>}
      {state === "idle" && next && <button onClick={() => load(next)} className="mt-4 rounded-full bg-yt-surface px-4 py-2 text-sm hover:bg-yt-hover">さらに表示</button>}
    </section>
  );
}
