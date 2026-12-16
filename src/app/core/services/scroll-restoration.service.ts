import { Injectable, NgZone, OnDestroy, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

interface ISavedReloadScrollState {
  readonly url: string;
  readonly x: number;
  readonly y: number;
  readonly ts: number;
}

const RELOAD_SCROLL_STORAGE_KEY = 'spider_math_reload_scroll_v1';
const RELOAD_STATE_MAX_AGE_MS = 30_000;
const RESTORE_TIMEOUT_MS = 2_800;
const SCROLL_SAVE_THROTTLE_MS = 120;

/**
 * Preserves and restores the user's exact viewport scroll position across browser refreshes (F5 / reload),
 * including pages with lazy-loaded `@defer` blocks and asynchronous API content that expand page height
 * after initial render. Never fights manual user scrolling or forward in-app route navigations.
 */
@Injectable({
  providedIn: 'root'
})
export class ScrollRestorationService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);

  private isInitialized = false;
  private isRestoring = false;
  private targetX = 0;
  private targetY = 0;
  private saveThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private restoreTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private restoreRafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private cleanupCancelListeners: (() => void) | null = null;

  private readonly handleScroll = (): void => {
    if (this.isRestoring) return;
    if (this.saveThrottleTimer !== null) return;
    this.saveThrottleTimer = setTimeout(() => {
      this.saveThrottleTimer = null;
      this.saveCurrentPosition();
    }, SCROLL_SAVE_THROTTLE_MS);
  };

  private readonly handleBeforeUnload = (): void => {
    this.saveCurrentPosition();
  };

  /**
   * Initializes passive scroll tracking and triggers reload restoration if the current page load
   * matches a saved refresh scroll snapshot. Safe to call once from `AppComponent.ngOnInit`.
   */
  init(): void {
    if (this.isInitialized || !isPlatformBrowser(this.platformId)) return;
    this.isInitialized = true;

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.handleScroll, { passive: true });
      window.addEventListener('pagehide', this.handleBeforeUnload);
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    });

    this.attemptReloadRestore();
  }

  /**
   * Cancels any active reload-scroll restoration (e.g. when the user navigates to a new route).
   */
  cancelPendingRestore(): void {
    this.stopRestorationLoop();
  }

  /**
   * Returns true while a reload scroll restoration is actively converging to the saved position.
   */
  isRestoringReloadScroll(): boolean {
    return this.isRestoring;
  }

  ngOnDestroy(): void {
    this.stopRestorationLoop();
    if (this.saveThrottleTimer !== null) {
      clearTimeout(this.saveThrottleTimer);
      this.saveThrottleTimer = null;
    }
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener('scroll', this.handleScroll);
      window.removeEventListener('pagehide', this.handleBeforeUnload);
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
  }

  private getCurrentLocationKey(): string {
    if (typeof window === 'undefined') return '/';
    return `${window.location.pathname}${window.location.search}`;
  }

  private saveCurrentPosition(): void {
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
    try {
      const payload: ISavedReloadScrollState = {
        url: this.getCurrentLocationKey(),
        x: Math.max(0, Math.round(window.scrollX || window.pageXOffset || 0)),
        y: Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0)),
        ts: Date.now()
      };
      sessionStorage.setItem(RELOAD_SCROLL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private-mode restrictions
    }
  }

  private readSavedPositionForCurrentUrl(): ISavedReloadScrollState | null {
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(RELOAD_SCROLL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<ISavedReloadScrollState>;
      if (
        typeof parsed?.url !== 'string' ||
        typeof parsed?.y !== 'number' ||
        typeof parsed?.x !== 'number' ||
        typeof parsed?.ts !== 'number'
      ) {
        return null;
      }
      if (parsed.url !== this.getCurrentLocationKey()) return null;
      if (Date.now() - parsed.ts > RELOAD_STATE_MAX_AGE_MS) return null;
      if (parsed.y <= 0 && parsed.x <= 0) return null;
      return {
        url: parsed.url,
        x: Math.max(0, parsed.x),
        y: Math.max(0, parsed.y),
        ts: parsed.ts
      };
    } catch {
      return null;
    }
  }

  private isBrowserReloadNavigation(): boolean {
    if (typeof performance === 'undefined') return false;
    try {
      const entries = performance.getEntriesByType?.('navigation') as PerformanceNavigationTiming[] | undefined;
      if (entries && entries.length > 0 && entries[0]?.type) {
        return entries[0].type === 'reload';
      }
    } catch {
      // Ignore Performance API quirks
    }
    return false;
  }

  private attemptReloadRestore(): void {
    if (typeof window === 'undefined') return;
    const saved = this.readSavedPositionForCurrentUrl();
    if (!saved) return;

    const isReload = this.isBrowserReloadNavigation();
    // Require either a confirmed reload navigation or a very recent same-URL snapshot (< 5s)
    if (!isReload && Date.now() - saved.ts > 5_000) return;

    this.targetX = saved.x;
    this.targetY = saved.y;
    this.isRestoring = true;

    try {
      if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
      }
    } catch {
      // Ignore history API restrictions
    }

    this.ngZone.runOutsideAngular(() => {
      this.attachUserCancelListeners();

      const applyScroll = (): void => {
        if (!this.isRestoring) return;
        window.scrollTo({ top: this.targetY, left: this.targetX, behavior: 'auto' });

        const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const reachedTarget =
          maxScrollY >= this.targetY &&
          Math.abs((window.scrollY || 0) - this.targetY) <= 2;

        if (reachedTarget) {
          this.stopRestorationLoop();
        }
      };

      applyScroll();
      this.restoreRafId = requestAnimationFrame(() => {
        this.restoreRafId = null;
        applyScroll();
      });

      if (typeof ResizeObserver !== 'undefined' && document.body) {
        this.resizeObserver = new ResizeObserver(() => {
          applyScroll();
        });
        this.resizeObserver.observe(document.body);
      }

      this.restoreTimeoutTimer = setTimeout(() => {
        applyScroll();
        this.stopRestorationLoop();
      }, RESTORE_TIMEOUT_MS);
    });
  }

  private attachUserCancelListeners(): void {
    const cancel = () => this.stopRestorationLoop();
    const cancelOnKey = (evt: KeyboardEvent) => {
      if (
        evt.key === 'ArrowDown' ||
        evt.key === 'ArrowUp' ||
        evt.key === 'PageDown' ||
        evt.key === 'PageUp' ||
        evt.key === 'Home' ||
        evt.key === 'End' ||
        evt.key === ' '
      ) {
        this.stopRestorationLoop();
      }
    };

    window.addEventListener('wheel', cancel, { passive: true, once: true });
    window.addEventListener('touchstart', cancel, { passive: true, once: true });
    window.addEventListener('pointerdown', cancel, { passive: true, once: true });
    window.addEventListener('keydown', cancelOnKey, { passive: true });

    this.cleanupCancelListeners = () => {
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancelOnKey);
    };
  }

  private stopRestorationLoop(): void {
    this.isRestoring = false;
    if (this.restoreTimeoutTimer !== null) {
      clearTimeout(this.restoreTimeoutTimer);
      this.restoreTimeoutTimer = null;
    }
    if (this.restoreRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.restoreRafId);
      this.restoreRafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.cleanupCancelListeners) {
      this.cleanupCancelListeners();
      this.cleanupCancelListeners = null;
    }
  }
}
