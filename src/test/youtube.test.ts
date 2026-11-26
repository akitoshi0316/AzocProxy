import { describe, it, expect } from "vitest";
import { extractVideoId, mediaUrl, isAllowedMediaHost } from "@/lib/youtube";

describe("youtube", () => {
  it("extracts ids from common URL forms", () => {
    expect(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
  it("only relays media from allow-listed hosts, hiding the original URL", () => {
    expect(isAllowedMediaHost("proxy.piped.private.coffee")).toBe(true);
    expect(isAllowedMediaHost("i.ytimg.com")).toBe(false);
    expect(mediaUrl("https://i.ytimg.com/vi/x.jpg")).toBe("");
    const m = mediaUrl("https://proxy.piped.private.coffee/vi/x.jpg");
    expect(m.startsWith("/public/yt-media?u=")).toBe(true);
    expect(m).not.toContain("piped");
  });
});
