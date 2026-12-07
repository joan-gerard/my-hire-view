/**
 * Supported URL formats (YouTube or youtu.be hosts only):
 * - youtube.com/watch?v=VIDEO_ID
 * - youtu.be/VIDEO_ID
 * - youtube.com/embed/VIDEO_ID
 * - youtube.com/shorts/VIDEO_ID (YouTube Shorts)
 */

/**
 * Parse a URL for YouTube helpers. Accepts http(s) only (and bare hosts that
 * become https for parsing). Other schemes (ftp, javascript, …) fail.
 */
function parseHttpUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    try {
      parsed = new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  return parsed;
}

/**
 * Ensure a value that preview accepts can also pass `z.httpUrl()` on save.
 * Schemeless YouTube hosts (e.g. `youtu.be/ID`) get `https://` prepended.
 */
export function canonicalizeYouTubeUrlInput(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) return trimmed;
  return extractVideoId(trimmed) ? `https://${trimmed}` : trimmed;
}

/** True for youtube.com / *.youtube.com / youtu.be (not lookalike hosts). */
export function isYouTubeHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (host === "youtu.be" || host === "www.youtu.be") return true;
  return host === "youtube.com" || host.endsWith(".youtube.com");
}

/**
 * Extract a video id only when the URL’s host is YouTube or youtu.be.
 * Substring matches on unrelated sites (e.g. evil.com?...youtube.com/watch) fail.
 */
export function extractVideoId(url: string): string | null {
  if (!url || typeof url !== "string") return null;

  const parsed = parseHttpUrl(url);
  if (!parsed || !isYouTubeHost(parsed.hostname)) return null;

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === "youtu.be" || host === "www.youtu.be") {
    const id = path.replace(/^\/+/, "").split("/")[0] ?? "";
    return id && !id.includes("?") ? id : null;
  }

  const shorts = path.match(/^\/shorts\/([^/]+)\/?$/i);
  if (shorts?.[1]) return shorts[1];

  const embed = path.match(/^\/embed\/([^/]+)\/?$/i);
  if (embed?.[1]) return embed[1];

  if (/^\/watch\/?$/i.test(path) || path === "/watch") {
    const fromQuery = parsed.searchParams.get("v")?.trim();
    if (fromQuery) return fromQuery;
  }

  // Rare: /watch/VIDEO_ID
  const watchPath = path.match(/^\/watch\/([^/]+)\/?$/i);
  if (watchPath?.[1]) return watchPath[1];

  return null;
}

/** Returns true if the URL is a YouTube Shorts URL (youtube.com/shorts/...). */
export function isYouTubeShortUrl(url: string): boolean {
  if (!url || typeof url !== "string") return false;
  const parsed = parseHttpUrl(url);
  if (!parsed || !isYouTubeHost(parsed.hostname)) return false;
  return /^\/shorts\//i.test(parsed.pathname);
}

export function validateYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== "string") {
    return false;
  }

  const videoId = extractVideoId(url);
  return videoId !== null;
}

export function generateEmbedUrl(url: string): string {
  const videoId = extractVideoId(url);
  if (!videoId) {
    throw new Error("Invalid YouTube URL");
  }
  return `https://www.youtube.com/embed/${videoId}`;
}
