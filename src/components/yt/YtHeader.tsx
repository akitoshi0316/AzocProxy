import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Search } from "lucide-react";
import { extractVideoId } from "@/lib/youtube";
import logo from "@/assets/azoc-icon.png.asset.json";

export function YtHeader({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const navigate = useNavigate();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    if (!text) return;
    const id = extractVideoId(text);
    if (id) navigate({ to: "/watch", search: { v: id } });
    else navigate({ to: "/results", search: { q: text } });
  };
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-4 bg-yt-bg px-4">
      <Link to="/" className="flex shrink-0 items-center gap-1.5">
        <img src={logo.url} alt="" className="h-7 w-7 rounded-md" />
        <span className="font-semibold tracking-tight text-yt-text">
          Azoc<span className="text-yt-red">Tube</span>
        </span>
      </Link>
      <form onSubmit={submit} className="mx-auto flex w-full max-w-xl">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="検索"
          className="h-10 flex-1 rounded-l-full border border-yt-border bg-yt-bg px-4 text-yt-text outline-none placeholder:text-yt-muted focus:border-ring"
        />
        <button aria-label="検索" className="flex h-10 w-16 items-center justify-center rounded-r-full border border-l-0 border-yt-border bg-yt-surface text-yt-text hover:bg-yt-hover">
          <Search className="h-5 w-5" />
        </button>
      </form>
      <div className="w-24 shrink-0" />
    </header>
  );
}
