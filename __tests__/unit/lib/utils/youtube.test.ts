import { describe, it, expect } from "vitest";
import {
  canonicalizeYouTubeUrlInput,
  extractVideoId,
  generateEmbedUrl,
  isYouTubeHost,
  isYouTubeShortUrl,
  validateYouTubeUrl,
} from "@/lib/utils/youtube";

describe("youtube utils", () => {
  it("extracts ids from watch, short, embed, and shorts URLs", () => {
    expect(
      extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
    expect(
      extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30"),
    ).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(
      extractVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
    expect(
      extractVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("rejects non-YouTube hosts even when the path looks like a watch URL", () => {
    expect(
      extractVideoId(
        "https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ",
      ),
    ).toBeNull();
    expect(
      extractVideoId(
        "https://evil.example/?q=https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      ),
    ).toBeNull();
    expect(
      extractVideoId("https://notyoutube.com/watch?v=dQw4w9WgXcQ"),
    ).toBeNull();
    expect(validateYouTubeUrl("https://vimeo.com/123")).toBe(false);
  });

  it("rejects non-http(s) schemes that URL() would otherwise parse", () => {
    expect(
      extractVideoId("ftp://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBeNull();
    expect(
      extractVideoId("javascript:www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBeNull();
    expect(validateYouTubeUrl("ftp://youtu.be/dQw4w9WgXcQ")).toBe(false);
  });

  it("still accepts bare youtube hosts by assuming https", () => {
    expect(extractVideoId("youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(
      extractVideoId("www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("canonicalizeYouTubeUrlInput prepends https for bare YouTube hosts", () => {
    expect(canonicalizeYouTubeUrlInput("youtu.be/dQw4w9WgXcQ")).toBe(
      "https://youtu.be/dQw4w9WgXcQ",
    );
    expect(
      canonicalizeYouTubeUrlInput("https://youtu.be/dQw4w9WgXcQ"),
    ).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(canonicalizeYouTubeUrlInput("not-a-youtube-host/x")).toBe(
      "not-a-youtube-host/x",
    );
  });

  it("isYouTubeHost allows youtube.com and youtu.be only", () => {
    expect(isYouTubeHost("youtube.com")).toBe(true);
    expect(isYouTubeHost("www.youtube.com")).toBe(true);
    expect(isYouTubeHost("m.youtube.com")).toBe(true);
    expect(isYouTubeHost("youtu.be")).toBe(true);
    expect(isYouTubeHost("notyoutube.com")).toBe(false);
    expect(isYouTubeHost("evil.com")).toBe(false);
  });

  it("validateYouTubeUrl requires a parseable id on a YouTube host", () => {
    expect(validateYouTubeUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(validateYouTubeUrl("https://vimeo.com/123")).toBe(false);
    expect(validateYouTubeUrl("")).toBe(false);
  });

  it("detects Shorts URLs and builds embed URLs", () => {
    expect(
      isYouTubeShortUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
    ).toBe(true);
    expect(
      isYouTubeShortUrl("https://evil.example/youtube.com/shorts/dQw4w9WgXcQ"),
    ).toBe(false);
    expect(
      generateEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("https://www.youtube.com/embed/dQw4w9WgXcQ");
  });
});
