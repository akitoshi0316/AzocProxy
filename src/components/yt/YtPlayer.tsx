import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getVideo } from "@/lib/youtube.functions";

type Props = {
  id: string; poster: string; streams: { quality: string; url: string }[];
  playbackError: string | null;
};

export function YtPlayer({ id, poster, streams: initialStreams, playbackError }: Props) {
  const [streams, setStreams] = useState(initialStreams);
  const [quality, setQuality] = useState(0);
  const [error, setError] = useState(playbackError);
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);
  const pending = useRef(false);
  const fetchVideo = useServerFn(getVideo);
  const src = streams[quality]?.url;

  const retry = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const result = await fetchVideo({ data: { id, refresh: true } });
      setStreams(result.streams);
      setQuality(0);
      setGeneration((n) => n + 1);
      setError(result.playbackError);
    } catch (e) {
      setError(e instanceof Error ? e.message : "動画を再取得できませんでした。時間をおいて再試行してください。");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <div className="aspect-video w-full overflow-hidden rounded-xl bg-yt-surface">
        {error || !src ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center" role="status" aria-live="polite">
            <CircleAlert className="h-7 w-7 shrink-0 text-yt-muted" />
            <p className="max-w-lg text-sm text-yt-text">{error ?? "この動画は現在再生できません。"}</p>
            <Button variant="secondary" disabled={busy} onClick={() => void retry()}>
              <RefreshCw className={busy ? "motion-safe:animate-spin" : ""} />
              {busy ? "再取得中…" : "再試行"}
            </Button>
          </div>
        ) : (
          <video key={`${src}:${generation}`} src={src} poster={poster || undefined} controls autoPlay playsInline
            onError={() => setError("動画の配信が中断されました。再試行して動画URLを再取得してください。")}
            className="h-full w-full bg-yt-bg" />
        )}
      </div>
      {streams.length > 1 && !error && (
        <div className="mt-2 flex justify-end">
          <select value={quality} onChange={(e) => setQuality(Number(e.target.value))} aria-label="画質"
            className="h-9 rounded-full bg-yt-surface px-3 text-sm outline-none hover:bg-yt-hover">
            {streams.map((s, i) => <option key={`${s.quality}:${i}`} value={i}>{s.quality}</option>)}
          </select>
        </div>
      )}
    </>
  );
}