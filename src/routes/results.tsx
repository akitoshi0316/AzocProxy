import { createFileRoute, Link } from "@tanstack/react-router";
import { YtHeader } from "@/components/yt/YtHeader";
import { searchVideos } from "@/lib/youtube.functions";
import { formatCount, formatDuration } from "@/lib/youtube";

export const Route = createFileRoute("/results")({
  validateSearch: (s: Record<string, unknown>) => ({ q: typeof s["q"] === "string" ? s["q"] : "" }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ deps }) => (deps.q.trim() ? searchVideos({ data: { q: deps.q } }) : Promise.resolve([])),
  head: () => ({
    meta: [
      { title: "動画検索 — AzocProxy" },
      { name: "description", content: "フィルター越しでも動画を検索・視聴できるAzocProxyの動画検索。" },
      { property: "og:title", content: "動画検索 — AzocProxy" },
      { property: "og:description", content: "フィルター越しでも動画を検索・視聴できます。" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }) => (
    <div className="min-h-screen bg-yt-bg text-yt-text"><YtHeader /><p className="p-8 text-center text-yt-muted">{(error as Error).message}</p></div>
  ),
  component: Results,
});

function Results() {
  const { q } = Route.useSearch();
  const items = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-yt-bg text-yt-text">
      <YtHeader initial={q} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-4">
        {items.length === 0 && <p className="py-16 text-center text-yt-muted">動画が見つかりませんでした</p>}
        {items.map((v) => (
          <Link key={v.id} to="/watch" search={{ v: v.id }} className="flex gap-4">
            <div className="relative aspect-video w-[360px] max-w-[45%] shrink-0 overflow-hidden rounded-xl bg-yt-surface">
              {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {v.duration > 0 && <span className="absolute bottom-1 right-1 rounded bg-yt-bg/80 px-1 text-xs font-medium">{formatDuration(v.duration)}</span>}
            </div>
            <div className="min-w-0 py-1">
              <h2 className="line-clamp-2 text-lg leading-snug">{v.title}</h2>
              <p className="mt-1 text-xs text-yt-muted">{formatCount(v.views)} 回視聴 • {v.uploaded}</p>
              <div className="mt-3 flex items-center gap-2 text-xs text-yt-muted">
                {v.authorAvatar && <img src={v.authorAvatar} alt="" loading="lazy" className="h-6 w-6 rounded-full" />}
                {v.author}
              </div>
            </div>
          </Link>
        ))}
      </main>
    </div>
  );
}
