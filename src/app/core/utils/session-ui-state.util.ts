/**
 * SSR-safe helpers for persisting transient UI view state and text drafts in `sessionStorage`
 * so browser refreshes (F5 / reload) return the user to the exact open view/modal without
 * ever storing sensitive credentials, PINs, or heavy binary/base64 payloads.
 */

const SENSITIVE_KEY_PATTERN = /(password|passwd|pin|token|secret|accesscode|bootstrap|apikey|api_key)/i;
const BINARY_URI_PREFIX_PATTERN = /^(data:(image|application|audio|video)\/|blob:)/i;
const DEFAULT_MAX_DRAFT_BYTES = 65_536;

let cachedReloadDecision: boolean | null = null;

export function isBrowserReloadNavigation(): boolean {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return false;
  if (cachedReloadDecision !== null) return cachedReloadDecision;
  try {
    const entries = performance.getEntriesByType?.('navigation') as
      | PerformanceNavigationTiming[]
      | undefined;
    if (entries && entries.length > 0 && entries[0]?.type) {
      cachedReloadDecision = entries[0].type === 'reload';
      return cachedReloadDecision;
    }
    const legacyNav = (performance as unknown as { navigation?: { type?: number } }).navigation;
    if (legacyNav && typeof legacyNav.type === 'number') {
      cachedReloadDecision = legacyNav.type === 1;
      return cachedReloadDecision;
    }
  } catch {
    // Ignore Performance API quirks
  }
  cachedReloadDecision = false;
  return false;
}

/**
 * Resets cached navigation type detection (intended exclusively for unit tests).
 */
export function resetReloadNavigationCacheForTests(): void {
  cachedReloadDecision = null;
}

export function readSessionUiState<T>(key: string): T | null {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeSessionUiState<T>(key: string, value: T | null): void {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(key);
      return;
    }
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore private-mode or quota errors
  }
}

function sanitizeDraftNode(node: unknown, depth: number): unknown {
  if (depth > 8 || node === null || node === undefined) return node ?? null;

  if (typeof node === 'string') {
    if (BINARY_URI_PREFIX_PATTERN.test(node.trim())) {
      return '';
    }
    return node.length > 16_000 ? node.slice(0, 16_000) : node;
  }

  if (typeof node === 'number' || typeof node === 'boolean') {
    return node;
  }

  if (Array.isArray(node)) {
    return node.slice(0, 200).map((item) => sanitizeDraftNode(item, depth + 1));
  }

  if (typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) continue;
      if (typeof v === 'function' || typeof v === 'symbol' || v === undefined) continue;
      out[k] = sanitizeDraftNode(v, depth + 1);
    }
    return out;
  }

  return null;
}

/**
 * Strips credentials, PINs, tokens, and base64/blob media payloads from a draft object
 * and enforces a strict byte ceiling so `sessionStorage` stays fast and lean.
 */
export function sanitizeDraftPayload<T>(
  raw: T,
  maxBytes: number = DEFAULT_MAX_DRAFT_BYTES
): T | null {
  if (raw === null || raw === undefined) return null;
  try {
    const sanitized = sanitizeDraftNode(raw, 0);
    const serialized = JSON.stringify(sanitized);
    if (!serialized || serialized.length > maxBytes) {
      return null;
    }
    return sanitized as T;
  } catch {
    return null;
  }
}
