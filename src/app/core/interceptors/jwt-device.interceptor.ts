import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { DeviceFingerprintService } from '../auth/device-fingerprint.service';

/**
 * Explicit allowlist of trusted backend API origins allowed to receive
 * Bearer JWT credentials and X-Device-UUID headers on absolute requests.
 */
export const TRUSTED_API_ORIGINS: ReadonlyArray<string> = [
  'https://spider-math.com',
  'https://www.spider-math.com',
  'https://spider-math-back-end.vercel.app'
];

const SAME_ORIGIN_API_PATH_RE = /^\/api(?:\/|\?|$)/;
const CONTROL_CHAR_OR_BACKSLASH_RE = /[\x00-\x1f\x7f\\]/;

/**
 * Strict allowlist predicate determining whether an outgoing HttpClient URL
 * is permitted to receive the user's Bearer JWT and X-Device-UUID headers.
 *
 * Permits ONLY:
 * 1. Same-origin relative `/api` or `/api/...` paths (rejecting `//` protocol-relative URLs).
 * 2. Absolute URLs whose origin matches the current browser origin or `TRUSTED_API_ORIGINS`
 *    AND whose pathname begins with `/api` (`/api` or `/api/...`).
 */
export function isTrustedApiRequestUrl(
  rawUrl: string,
  currentOrigin?: string | null,
  trustedOrigins: ReadonlyArray<string> = TRUSTED_API_ORIGINS
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const url = rawUrl.trim();
  if (!url || CONTROL_CHAR_OR_BACKSLASH_RE.test(url)) return false;

  // Reject protocol-relative URLs (e.g. //evil.com/api/v1) explicitly
  if (url.startsWith('//')) return false;

  // Same-origin relative API paths
  if (url.startsWith('/')) {
    return SAME_ORIGIN_API_PATH_RE.test(url);
  }

  // Absolute URLs must match HTTPS (or same-origin HTTP in local dev) + trusted origin + /api path
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  const isCurrentOrigin =
    Boolean(currentOrigin) && normalizedOrigin === currentOrigin!.toLowerCase();
  const isConfiguredOrigin =
    parsed.protocol === 'https:' &&
    trustedOrigins.some((origin) => origin.toLowerCase() === normalizedOrigin);

  if (!isCurrentOrigin && !isConfiguredOrigin) {
    return false;
  }

  return SAME_ORIGIN_API_PATH_RE.test(parsed.pathname);
}

/**
 * Functional HTTP Interceptor that attaches the Bearer JWT token
 * and the composite X-Device-UUID header ONLY to allowlisted API requests.
 */
export const jwtDeviceInterceptor: HttpInterceptorFn = (req, next) => {
  const currentOrigin = typeof window !== 'undefined' ? window.location?.origin : null;
  if (!isTrustedApiRequestUrl(req.url, currentOrigin)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const fingerprintService = inject(DeviceFingerprintService);

  const token = authService.currentToken();
  const deviceUuid = fingerprintService.getExistingDeviceUuidSync();

  const headers: Record<string, string> = {};

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (
    deviceUuid &&
    deviceUuid !== 'SM-PENDING-FINGERPRINT' &&
    deviceUuid !== 'SSR_STATIC_DEVICE_NODE'
  ) {
    headers['X-Device-UUID'] = deviceUuid;
  }

  const clonedReq = req.clone({
    setHeaders: headers
  });

  return next(clonedReq);
};
