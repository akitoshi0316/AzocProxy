import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRelayMedia, resolveRelayVideo, VIDEO_RELAYS } from "@/lib/youtube-relay.server";

const media = "https://proxy.piped.private.coffee/videoplayback?token=old";
const video = {
  title: "Me at the zoo", videoStreams: [
    { url: media, quality: "240p", mimeType: "video/mp4", videoOnly: false },
  ],
};
const json = (value: unknown) => Response.json(value);
afterEach(() => vi.unstubAllGlobals());

describe("relay playback recovery", () => {
  it("refreshes the signed URL after a media 403, not just a healthy metadata response", async () => {
    const fresh = media.replace("old", "fresh");
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/streams/") && url.includes("?refresh=")) {
        return json({ ...video, videoStreams: [{ ...video.videoStreams[0], url: fresh }] });
      }
      if (url.includes("/streams/")) return json(video);
      if (url === fresh) return new Response("bytes", { status: 206, headers: { "content-type": "video/mp4" } });
      return new Response(null, { status: 403 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await resolveRelayVideo("jNQXAC9IVRw");
    expect(result.error).toBeNull();
    expect(result.streams[0]?.url).toBe(fresh);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const probeOptions = fetchMock.mock.calls[1];
    expect(probeOptions?.[0].toString()).toBe(media);
  });

  it("tries another approved relay if the first relay cannot deliver video bytes", async () => {
    const alternative = "https://pipedproxy.kavin.rocks/videoplayback?token=working";
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith(`${VIDEO_RELAYS[1]}/streams/`)) {
        return json({ ...video, videoStreams: [{ ...video.videoStreams[0], url: alternative }] });
      }
      if (url.includes("/streams/")) return json(video);
      return new Response(null, { status: url === alternative ? 206 : 403, headers: { "content-type": "video/mp4" } });
    }));
    const result = await resolveRelayVideo("jNQXAC9IVRw");
    expect(result.error).toBeNull();
    expect(result.streams[0]?.url).toBe(alternative);
  });

  it("retains metadata and reports unavailable playback when every media probe returns 403", async () => {
    const mock = vi.fn(async (input: string | URL | Request) => String(input).includes("/streams/")
      ? json(video) : new Response(null, { status: 403 }));
    vi.stubGlobal("fetch", mock);
    const result = await resolveRelayVideo("jNQXAC9IVRw");
    expect(result.video?.title).toBe("Me at the zoo");
    expect(result.streams).toEqual([]);
    expect(result.error).not.toBeNull();
    expect(mock).toHaveBeenCalledTimes(12); // three relays, at most two attempts each
  });

  it("never follows redirects to Google, private hosts or the app origin", async () => {
    for (const location of ["https://rr3.googlevideo.com/videoplayback", "https://127.0.0.1/private", "https://oza.crawdy.app/"]) {
      const mock = vi.fn(async () => new Response(null, { status: 302, headers: { location } }));
      vi.stubGlobal("fetch", mock);
      await expect(fetchRelayMedia(new URL(media), {}, new AbortController().signal)).rejects.toThrow("Disallowed media destination");
      expect(mock).toHaveBeenCalledTimes(1);
    }
  });

  it("forwards the Range header across approved media redirects", async () => {
    const next = "https://proxy.piped.private.coffee/next";
    const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("range")).toBe("bytes=0-1023");
      expect(init?.redirect).toBe("manual");
      return String(input) === media
        ? new Response(null, { status: 302, headers: { location: next } })
        : new Response("bytes", { status: 206, headers: { "content-type": "video/mp4" } });
    });
    vi.stubGlobal("fetch", mock);
    const response = await fetchRelayMedia(new URL(media), { range: "bytes=0-1023" }, new AbortController().signal);
    expect(response.status).toBe(206);
    expect(mock).toHaveBeenCalledTimes(2);
  });
});