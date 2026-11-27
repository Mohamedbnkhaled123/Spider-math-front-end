/**
 * Pure YouTube URL parsing and embed URL builder utilities.
 * Handles bare 11-char IDs, standard watch URLs, youtu.be short links,
 * embed/v/shorts/live paths, youtube-nocookie.com, and YouTube community posts.
 */

const YOUTUBE_ID_PATTERN =
  /(?:youtu\.be\/|(?:youtube|youtube-nocookie)\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/;

const RAW_VIDEO_ID_PATTERN = /^[\w-]{11}$/;

/**
 * Extracts a canonical 11-character YouTube video ID from a URL or bare token.
 * Returns `null` when the input is empty or not a valid YouTube video URL/ID.
 */
export function extractYoutubeVideoId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim();
  if (!clean) return null;

  if (
    RAW_VIDEO_ID_PATTERN.test(clean) &&
    !clean.includes('/') &&
    !clean.includes('?') &&
    !clean.includes('.') &&
    !clean.includes(':')
  ) {
    return clean;
  }

  const match = clean.match(YOUTUBE_ID_PATTERN);
  return match?.[1] ?? null;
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
  if (!videoId) return null;

  const params = new URLSearchParams();
  params.set('autoplay', options.autoplay === false ? '0' : '1');
  params.set('rel', String(options.rel ?? 0));
  params.set('modestbranding', String(options.modestbranding ?? 1));
  if (options.enableJsApi) {
    params.set('enablejsapi', '1');
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}
