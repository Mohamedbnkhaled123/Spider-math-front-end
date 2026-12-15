import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

/**
 * Pure YouTube URL parsing and safe embed URL builder utilities.
 * Handles bare 11-char IDs, standard watch URLs, youtu.be short links,
 * embed/v/shorts/live paths, youtube-nocookie.com, and YouTube community posts.
 */

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtu.be',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);

/**
 * Extracts a canonical 11-character YouTube video ID from a verified YouTube URL or bare ID.
 * Rejects non-YouTube hosts, javascript:/data: URIs, and malformed tokens.
 */
export function extractYoutubeVideoId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim();
  if (!clean) return null;

  if (
    YOUTUBE_VIDEO_ID_RE.test(clean) &&
    !clean.includes('/') &&
    !clean.includes('?') &&
    !clean.includes('.') &&
    !clean.includes(':') &&
    !clean.includes('\\')
  ) {
    return clean;
  }

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidate: string | null = null;
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    candidate = segments[0] ?? null;
  } else if (segments[0] === 'watch') {
    candidate = parsed.searchParams.get('v');
  } else if (
    segments[0] === 'embed' ||
    segments[0] === 'v' ||
    segments[0] === 'shorts' ||
    segments[0] === 'live'
  ) {
    candidate = segments[1] ?? null;
  }

  return candidate && YOUTUBE_VIDEO_ID_RE.test(candidate) ? candidate : null;
}

/**
 * Returns `true` when the URL points to a YouTube Community / Post link
 * rather than an embeddable video.
 */
export function isYoutubeCommunityPost(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return !extractYoutubeVideoId(trimmed) && (trimmed.includes('/post/') || trimmed.includes('/community'));
}

export interface IYoutubeEmbedOptions {
  readonly autoplay?: boolean;
  readonly rel?: 0 | 1;
  readonly modestbranding?: 0 | 1;
  readonly enableJsApi?: boolean;
}

/**
 * Builds a privacy-enhanced `youtube-nocookie.com` embed URL from a video URL or bare ID.
 * Returns `null` if no valid 11-char video ID can be extracted.
 */
export function buildYoutubeEmbedUrl(
  urlOrId?: string | null,
  options: IYoutubeEmbedOptions = {}
): string | null {
  const videoId = extractYoutubeVideoId(urlOrId);
  if (!videoId || !YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

  const params = new URLSearchParams();
  params.set('autoplay', options.autoplay === false ? '0' : '1');
  params.set('rel', String(options.rel ?? 0));
  params.set('modestbranding', String(options.modestbranding ?? 1));
  if (options.enableJsApi) {
    params.set('enablejsapi', '1');
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

/**
 * Strictly validates an 11-character YouTube video ID and returns a sanitized
 * `https://www.youtube-nocookie.com/embed/<videoId>` `SafeResourceUrl`, or `null`
 * for any invalid, non-YouTube, `javascript:`, or `data:` input.
 */
export function safeYoutubeEmbedUrl(
  rawUrl: string | null | undefined,
  sanitizer: DomSanitizer,
  options: IYoutubeEmbedOptions = {}
): SafeResourceUrl | null {
  const embedUrl = buildYoutubeEmbedUrl(rawUrl, options);
  if (!embedUrl || !embedUrl.startsWith('https://www.youtube-nocookie.com/embed/')) {
    return null;
  }
  return sanitizer.bypassSecurityTrustResourceUrl(embedUrl);
}
