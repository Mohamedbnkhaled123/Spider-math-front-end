const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const INTERNAL_DUMMY_ORIGIN = 'https://spider-math.internal';

/**
 * Checks whether a candidate navigation target is a safe, same-origin internal
 * path (leading single `/`, no `//`, no backslashes `/\`, no control chars,
 * and resolves strictly to the same internal origin).
 */
export function isSafeInternalPath(rawUrl: string | null | undefined): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (CONTROL_CHARS_RE.test(trimmed)) return false;
  if (trimmed.includes('\\')) return false;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;

  try {
    const parsed = new URL(trimmed, INTERNAL_DUMMY_ORIGIN);
    if (parsed.origin !== INTERNAL_DUMMY_ORIGIN) return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitizes an untrusted redirect/navigation URL so only same-origin internal
 * application paths are permitted. Rejects protocol-relative URLs (`//`),
 * backslash tricks (`/\`), control characters, and any cross-origin or
 * non-path scheme (`https:`, `javascript:`, `data:`, etc.).
 */
export function sanitizeInternalPath(
  rawUrl: string | null | undefined,
  fallback: string = '/'
): string {
  const safeFallback = isSafeInternalPath(fallback) ? fallback.trim() : '/';
  if (!isSafeInternalPath(rawUrl)) {
    return safeFallback;
  }

  const parsed = new URL(rawUrl!.trim(), INTERNAL_DUMMY_ORIGIN);
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
