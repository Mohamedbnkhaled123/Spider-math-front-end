/**
 * Pure server-side security helpers for Angular SSR Express host allowlisting,
 * `/api` proxy SSRF/hop-by-hop hardening, CSP construction, and Cache-Control alignment.
 * Kept free of Node built-ins so both `src/server.ts` and Karma unit tests can import it.
 */

export const PRODUCTION_ALLOWED_HOSTS: ReadonlyArray<string> = [
  'spider-math.com',
  'www.spider-math.com'
];

export const DEV_ALLOWED_HOSTS: ReadonlyArray<string> = [
  'localhost',
  '127.0.0.1',
  'localhost:4000',
  'localhost:4200'
];

export const PERMISSIONS_POLICY_VALUE = 'camera=(self), microphone=(), geolocation=()';

export const HOP_BY_HOP_HEADERS: ReadonlySet<string> = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
]);

const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const API_PATH_PREFIX_RE = /^\/api(?:\/|$)/;
const VALID_HOST_ENTRY_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

export interface IAllowedHostsOptions {
  readonly nodeEnv?: string;
  readonly extraHosts?: string;
  readonly vercelUrl?: string;
}

/**
 * Builds the strict `AngularNodeAppEngine` `allowedHosts` list without `'*'`.
 * Localhost entries are permitted only when `nodeEnv !== 'production'`.
 */
export function resolveAllowedHosts(options: IAllowedHostsOptions = {}): string[] {
  const isProduction = options.nodeEnv === 'production';
  const hosts = new Set<string>(PRODUCTION_ALLOWED_HOSTS);

  if (!isProduction) {
    for (const devHost of DEV_ALLOWED_HOSTS) {
      hosts.add(devHost);
    }
  }

  const addCandidateHost = (raw: string | undefined): void => {
    if (!raw) return;
    const cleaned = raw
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .toLowerCase();
    if (!cleaned || cleaned === '*' || cleaned.includes('*')) return;
    if (!VALID_HOST_ENTRY_RE.test(cleaned)) return;
    hosts.add(cleaned);
  };

  if (options.extraHosts) {
    for (const part of options.extraHosts.split(',')) {
      addCandidateHost(part);
    }
  }
  addCandidateHost(options.vercelUrl);

  return Array.from(hosts);
}

/**
 * Validates and resolves an incoming `/api` proxy request path against the configured
 * backend base URL. Rejects protocol-relative `//`, backslashes, control chars,
 * non-`/api` paths, and any URL that would change the upstream origin.
 */
export function resolveSafeApiProxyUrl(
  rawOriginalUrl: string,
  backendBaseUrl: string
): URL | null {
  if (typeof rawOriginalUrl !== 'string' || typeof backendBaseUrl !== 'string') {
    return null;
  }

  const originalUrl = rawOriginalUrl.trim();
  if (!originalUrl || CONTROL_CHARS_RE.test(originalUrl) || originalUrl.includes('\\')) {
    return null;
  }

  if (originalUrl.startsWith('//')) {
    return null;
  }

  const pathOnly = originalUrl.split(/[?#]/, 1)[0];
  if (!API_PATH_PREFIX_RE.test(pathOnly) || pathOnly.includes('//')) {
    return null;
  }

  let base: URL;
  try {
    base = new URL(backendBaseUrl);
  } catch {
    return null;
  }

  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    return null;
  }

  let resolved: URL;
  try {
    resolved = new URL(originalUrl, base.origin);
  } catch {
    return null;
  }

  if (resolved.origin !== base.origin) {
    return null;
  }

  if (!API_PATH_PREFIX_RE.test(resolved.pathname) || resolved.pathname.includes('//')) {
    return null;
  }

  return resolved;
}

/**
 * Strips RFC 9110 hop-by-hop headers (including dynamic header tokens declared in
 * the `Connection` header) from request or response header bags.
 */
export function stripHopByHopHeaders(
  headers: Record<string, string | string[] | undefined>
): Record<string, string | string[]> {
  const dynamicHopByHop = new Set<string>();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'connection' && value) {
      const rawValues = Array.isArray(value) ? value : [value];
      for (const entry of rawValues) {
        for (const token of entry.split(',')) {
          const normalized = token.trim().toLowerCase();
          if (normalized) dynamicHopByHop.add(normalized);
        }
      }
    }
  }

  const sanitized: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    const lowerKey = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lowerKey) || dynamicHopByHop.has(lowerKey)) {
      continue;
    }
    sanitized[key] = value;
  }
  return sanitized;
}

/**
 * Builds the Content-Security-Policy header for Express SSR responses.
 * Restricts `localhost` connect-src entries to non-production environments and
 * allows `https://va.vercel-scripts.com` for `@vercel/speed-insights`.
 */
export function buildServerCspDirectives(requestPath: string, isProduction: boolean): string {
  if (requestPath === '/assets/desmos-sandbox.html') {
    return [
      "default-src 'none'",
      "script-src 'self' 'unsafe-eval' https://www.desmos.com https://*.desmos.com",
      "style-src 'self' 'unsafe-inline' https://www.desmos.com https://*.desmos.com",
      "font-src 'self' data: https://www.desmos.com https://*.desmos.com",
      "img-src 'self' data: blob: https://www.desmos.com https://*.desmos.com",
      "media-src 'self' data: blob: https://www.desmos.com https://*.desmos.com",
      "connect-src 'self' https://www.desmos.com https://*.desmos.com",
      "worker-src 'self' blob: https://www.desmos.com https://*.desmos.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'none'",
      "frame-ancestors 'self'"
    ].join('; ');
  }

  const devConnectOrigins = isProduction
    ? ''
    : ' http://localhost:5000 http://localhost:4000 http://localhost:4200 ws://localhost:4200';

  return [
    "default-src 'none'",
    "script-src 'self' 'sha256-8Bo1FIztXZMTBgLit+65JuX04bBoLIK78cB9ASBwtP8=' 'sha256-VM2mZqyEQZoLzoTrp5EigFvzQ0+f1wSeBuoOn95WHCg=' 'sha256-8sGKvDKC8crv9OBcqEMvqrNDWlm1/80h7NJpJzqOnLI=' 'sha256-+5QArUPlo9GeseHInpOvJtQw2xXvPxto/NC2kq4/QJg=' 'sha256-WAFInstuijDmkdZL9gTCFeDmZQw9HbGd+IA1OUdNqjo=' https://va.vercel-scripts.com https://www.youtube.com https://www.youtube-nocookie.com https://s.ytimg.com https://accounts.google.com https://apis.google.com https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/ https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: https: blob:",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://accounts.google.com https://www.desmos.com https://*.desmos.com",
    `connect-src 'self'${devConnectOrigins} https://spider-math.com https://*.spider-math.com https://spider-math-back-end.vercel.app https://accounts.google.com https://www.googleapis.com https://api.cloudinary.com https://*.cloudinary.com https://res.cloudinary.com https://api.dicebear.com https://*.youtube.com https://*.youtube-nocookie.com https://www.desmos.com https://*.desmos.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://vitals.vercel-insights.com https://va.vercel-scripts.com`,
    "media-src 'self' https: blob:",
    "worker-src 'self' blob: https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/ https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ');
}

/**
 * Aligns static file Cache-Control headers with `vercel.json`:
 * - HTML files & Service Worker (`sw.js`): `private, no-cache`
 * - Images/icons: `public, max-age=2592000, stale-while-revalidate=31536000`
 * - Unhashed `/assets/*` scripts/stylesheets (e.g. `desmos-sandbox.js`, `pdf.min.mjs`): `public, max-age=0, must-revalidate`
 * - Hashed JS/CSS bundles & static font assets: `public, max-age=31536000, immutable`
 * - Other assets: `public, max-age=0, must-revalidate`
 */
export function resolveStaticCacheControl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  if (normalized.endsWith('.html') || normalized.endsWith('/sw.js') || normalized === 'sw.js') {
    return 'private, no-cache';
  }
  if (/\.(?:avif|webp|png|jpg|jpeg|svg|ico)$/i.test(normalized)) {
    return 'public, max-age=2592000, stale-while-revalidate=31536000';
  }
  if (normalized.includes('/assets/') || normalized.startsWith('assets/')) {
    return 'public, max-age=0, must-revalidate';
  }
  if (/\.(?:js|mjs|css|woff2|woff|ttf)$/i.test(normalized)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=0, must-revalidate';
}
