import { Injectable, NgZone, OnDestroy, PLATFORM_ID, effect, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthService } from '../auth/auth.service';
import {
  isBrowserReloadNavigation,
  readSessionUiState,
  sanitizeDraftPayload,
  writeSessionUiState
} from '../utils/session-ui-state.util';

interface IScopedReloadEnvelope<T> {
  readonly route: string;
  readonly userId: string;
  readonly ts: number;
  readonly data: T;
}

const VIEW_STORAGE_PREFIX = 'spider_ui_reload_view_v2:';
const DRAFT_STORAGE_PREFIX = 'spider_ui_reload_draft_v2:';
const RELOAD_HEARTBEAT_KEY = 'spider_ui_reload_heartbeat_v2';
const RELOAD_STATE_MAX_AGE_MS = 30 * 60 * 1000;
const RELOAD_FALLBACK_WINDOW_MS = 30 * 60 * 1000;
const DEFAULT_DRAFT_DEBOUNCE_MS = 350;
export const SPIDER_SPA_NAV_EVENT = 'spider:spa-nav';

/**
 * Centralized, zero-jank reload state and debounced draft manager.
 * - Scopes all persisted UI view states & form drafts to `(pathname + currentUserId)`.
 * - Restores state ONLY on genuine browser refreshes (never leaks across fresh visits or user switches).
 * - Runs draft debounce timers strictly outside Angular Zone and flushes pending drafts on `pagehide`/`beforeunload`.
 */
@Injectable({
  providedIn: 'root'
})
export class UiReloadStateService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly authService = inject(AuthService);

  private readonly pendingDraftTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly pendingDraftFlushes = new Map<string, () => void>();
  private lastTrackedUserId: string | null = null;
  private hasInitializedUserEffect = false;
  private isUnloadBound = false;
  private reloadFallbackMatched: boolean | null = null;
  private hasNavigatedWithinSpa = false;

  private readonly handlePageUnload = (): void => {
    this.flushPendingDrafts();
    this.writeReloadHeartbeat();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.flushPendingDrafts();
      this.writeReloadHeartbeat();
    }
  };

  private readonly handleSpaNavEvent = (): void => {
    this.markSpaNavigation();
  };

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.reloadFallbackMatched = this.checkRecentUnloadHeartbeat();
      this.bindUnloadListeners();
    }

    // Automatically purge stored UI states & drafts if the authenticated account changes or signs out
    effect(() => {
      const uid = this.authService.currentUser()?._id ?? null;
      if (!this.hasInitializedUserEffect) {
        this.hasInitializedUserEffect = true;
        this.lastTrackedUserId = uid;
        return;
      }
      if (uid !== this.lastTrackedUserId) {
        const previousUid = this.lastTrackedUserId;
        this.lastTrackedUserId = uid;
        if (previousUid) {
          this.clearAllForUser(previousUid);
        }
      }
    });
  }

  /**
   * Returns true if the current page load is a browser refresh (F5, Ctrl+R, top-left Refresh button,
   * Hard Reload, or same-tab reload of the same route) and not an in-app SPA route transition.
   */
  isReloadSession(): boolean {
    if (!isPlatformBrowser(this.platformId) || this.hasNavigatedWithinSpa) return false;
    return isBrowserReloadNavigation() || this.reloadFallbackMatched === true;
  }

  /**
   * Called by AppComponent when the user navigates to a different route inside the SPA so
   * newly mounted views start fresh instead of replaying a prior browser reload flag.
   */
  markSpaNavigation(): void {
    this.hasNavigatedWithinSpa = true;
    this.reloadFallbackMatched = false;
    writeSessionUiState(RELOAD_HEARTBEAT_KEY, null);
  }

  /**
   * Persists a lightweight UI state object (open modal ID, sub-tab, expanded rows, filters)
   * scoped to the current route pathname and active user. Pass `null` to clear.
   */
  saveViewState<T>(key: string, value: T | null): void {
    if (!isPlatformBrowser(this.platformId) || !key) return;
    const storageKey = `${VIEW_STORAGE_PREFIX}${key}`;
    if (value === null || value === undefined) {
      writeSessionUiState(storageKey, null);
      return;
    }
    const envelope: IScopedReloadEnvelope<T> = {
      route: this.getCurrentPathname(),
      userId: this.getCurrentUserScope(),
      ts: Date.now(),
      data: value
    };
    writeSessionUiState(storageKey, envelope);
  }

  /**
   * Reads a previously saved UI view state ONLY when the current page load is a browser reload
   * matching the same route pathname and active user.
   */
  readReloadViewState<T>(key: string): T | null {
    if (!this.isReloadSession() || !key) return null;
    return this.readScopedEnvelope<T>(`${VIEW_STORAGE_PREFIX}${key}`);
  }

  /**
   * Reads a previously saved UI view state from sessionStorage regardless of browser reload flags
   * (used for open modal recovery after mobile app switching / background tab discard).
   * Still strictly scoped to matching route pathname, active user, and max age.
   */
  readSessionViewState<T>(key: string, maxAgeMs: number = 8 * 60 * 60 * 1000): T | null {
    if (!isPlatformBrowser(this.platformId) || !key) return null;
    return this.readScopedEnvelope<T>(`${VIEW_STORAGE_PREFIX}${key}`, maxAgeMs);
  }

  clearViewState(key: string): void {
    if (!isPlatformBrowser(this.platformId) || !key) return;
    writeSessionUiState(`${VIEW_STORAGE_PREFIX}${key}`, null);
  }

  /**
   * Schedules a debounced, sanitized text-draft write strictly outside Angular change detection.
   * Automatically flushes synchronously if the user refreshes before the debounce window completes.
   */
  scheduleDraftSave<T>(
    key: string,
    value: T | null,
    debounceMs: number = DEFAULT_DRAFT_DEBOUNCE_MS
  ): void {
    if (!isPlatformBrowser(this.platformId) || !key) return;

    this.cancelDraftTimer(key);

    if (value === null || value === undefined) {
      this.pendingDraftFlushes.delete(key);
      writeSessionUiState(`${DRAFT_STORAGE_PREFIX}${key}`, null);
      return;
    }

    const route = this.getCurrentPathname();
    const userId = this.getCurrentUserScope();

    const commit = () => {
      this.cancelDraftTimer(key);
      this.pendingDraftFlushes.delete(key);
      const sanitized = sanitizeDraftPayload(value);
      if (sanitized === null) {
        writeSessionUiState(`${DRAFT_STORAGE_PREFIX}${key}`, null);
        return;
      }
      const envelope: IScopedReloadEnvelope<T> = {
        route,
        userId,
        ts: Date.now(),
        data: sanitized
      };
      writeSessionUiState(`${DRAFT_STORAGE_PREFIX}${key}`, envelope);
    };

    this.pendingDraftFlushes.set(key, commit);
    this.ngZone.runOutsideAngular(() => {
      const timer = setTimeout(commit, Math.max(50, debounceMs));
      this.pendingDraftTimers.set(key, timer);
    });
  }

  /**
   * Reads a saved draft ONLY on a matching reload for the same route and user.
   */
  readReloadDraft<T>(key: string): T | null {
    if (!this.isReloadSession() || !key) return null;
    return this.readScopedEnvelope<T>(`${DRAFT_STORAGE_PREFIX}${key}`);
  }

  clearDraft(key: string): void {
    if (!isPlatformBrowser(this.platformId) || !key) return;
    this.cancelDraftTimer(key);
    this.pendingDraftFlushes.delete(key);
    writeSessionUiState(`${DRAFT_STORAGE_PREFIX}${key}`, null);
  }

  flushPendingDrafts(): void {
    const callbacks = Array.from(this.pendingDraftFlushes.values());
    this.pendingDraftFlushes.clear();
    for (const timer of this.pendingDraftTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingDraftTimers.clear();
    for (const cb of callbacks) {
      try {
        cb();
      } catch {
        // Ignore individual flush errors during unload
      }
    }
  }

  clearAllForUser(userId: string): void {
    if (!isPlatformBrowser(this.platformId) || typeof sessionStorage === 'undefined') return;
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (!k || (!k.startsWith(VIEW_STORAGE_PREFIX) && !k.startsWith(DRAFT_STORAGE_PREFIX))) {
          continue;
        }
        const env = readSessionUiState<Partial<IScopedReloadEnvelope<unknown>>>(k);
        if (!env || env.userId === userId) {
          keysToDelete.push(k);
        }
      }
      for (const k of keysToDelete) {
        sessionStorage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  ngOnDestroy(): void {
    this.flushPendingDrafts();
    if (this.isUnloadBound && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageUnload);
      window.removeEventListener('beforeunload', this.handlePageUnload);
      window.removeEventListener(SPIDER_SPA_NAV_EVENT, this.handleSpaNavEvent);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      this.isUnloadBound = false;
    }
  }

  private bindUnloadListeners(): void {
    if (this.isUnloadBound || typeof window === 'undefined') return;
    this.isUnloadBound = true;
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('pagehide', this.handlePageUnload);
      window.addEventListener('beforeunload', this.handlePageUnload);
      window.addEventListener(SPIDER_SPA_NAV_EVENT, this.handleSpaNavEvent);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
    });
  }

  private cancelDraftTimer(key: string): void {
    const existing = this.pendingDraftTimers.get(key);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.pendingDraftTimers.delete(key);
    }
  }

  private getCurrentPathname(): string {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname || '/';
  }

  private getCurrentUserScope(): string {
    return this.authService.currentUser()?._id || 'guest';
  }

  private readScopedEnvelope<T>(
    storageKey: string,
    maxAgeMs: number = RELOAD_STATE_MAX_AGE_MS
  ): T | null {
    const env = readSessionUiState<Partial<IScopedReloadEnvelope<T>>>(storageKey);
    if (!env || typeof env.route !== 'string' || typeof env.ts !== 'number') {
      return null;
    }
    if (env.route !== this.getCurrentPathname()) {
      return null;
    }
    if (Date.now() - env.ts > maxAgeMs) {
      writeSessionUiState(storageKey, null);
      return null;
    }
    const currentUser = this.getCurrentUserScope();
    if (env.userId && env.userId !== currentUser) {
      return null;
    }
    return env.data !== undefined ? env.data : null;
  }

  private writeReloadHeartbeat(): void {
    writeSessionUiState(RELOAD_HEARTBEAT_KEY, {
      route: this.getCurrentPathname(),
      ts: Date.now()
    });
  }

  private checkRecentUnloadHeartbeat(): boolean {
    const beat = readSessionUiState<{ route?: string; ts?: number }>(RELOAD_HEARTBEAT_KEY);
    if (!beat || typeof beat.route !== 'string' || typeof beat.ts !== 'number') {
      return false;
    }
    return (
      beat.route === this.getCurrentPathname() &&
      Date.now() - beat.ts <= RELOAD_FALLBACK_WINDOW_MS
    );
  }
}
