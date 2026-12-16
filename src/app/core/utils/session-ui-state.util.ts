/**
 * SSR-safe helpers for persisting transient UI view state (active sub-tabs, open curriculum panel)
 * in `sessionStorage` so browser refreshes return the user to the exact view they were inspecting.
 */

export function isBrowserReloadNavigation(): boolean {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return false;
  try {
    const entries = performance.getEntriesByType?.('navigation') as PerformanceNavigationTiming[] | undefined;
    return Boolean(entries && entries.length > 0 && entries[0]?.type === 'reload');
  } catch {
    return false;
  }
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
