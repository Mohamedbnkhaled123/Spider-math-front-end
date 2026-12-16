import { Injectable, NgZone, OnDestroy, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { isBrowserReloadNavigation } from '../utils/session-ui-state.util';

interface ISavedScrollAnchor {
  readonly id: string;
  readonly offsetTop: number;
}

interface ISavedContainerScroll {
  readonly top: number;
  readonly left: number;
}

interface ISavedReloadScrollState {
  readonly url: string;
  readonly x: number;
  readonly y: number;
  readonly anchor?: ISavedScrollAnchor | null;
  readonly containers?: Record<string, ISavedContainerScroll>;
  readonly ts: number;
}

const RELOAD_SCROLL_STORAGE_KEY = 'spider_math_reload_scroll_v2';
const RELOAD_STATE_MAX_AGE_MS = 60_000;
const RESTORE_TIMEOUT_MS = 4_500;
const SCROLL_SAVE_THROTTLE_MS = 140;
const STABLE_FRAMES_REQUIRED = 2;

/**
 * Precision BOM + Nested Container + Anchor Scroll Restoration Engine.
 * - Tracks `window` pixel coordinates, top-most `[data-restore-anchor]` element offset,
 *   and every nested `[data-restore-scroll]` div/modal via a passive capture listener outside Angular Zone.
 * - On browser reload, converges cleanly to exact 1px positions even when modals, `@defer` blocks,
 *   and async API content mount or expand asynchronously — and yields instantly on manual user input.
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
  private targetAnchor: ISavedScrollAnchor | null = null;
  private windowStableFrames = 0;
  private windowRestored = true;

  private readonly liveContainerScrolls = new Map<string, ISavedContainerScroll>();
  private readonly pendingContainers = new Map<
    string,
    { top: number; left: number; stableFrames: number }
  >();
  private readonly observedResizeTargets = new WeakSet<Element>();

  private saveThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private restoreTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private restoreRafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private cleanupCancelListeners: (() => void) | null = null;

  private readonly handleWindowScroll = (): void => {
    if (this.isRestoring) return;
    this.scheduleSave();
  };

  private readonly handleCaptureScroll = (event: Event): void => {
    if (this.isRestoring) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const containerId = target.getAttribute('data-restore-scroll');
    if (!containerId) return;

    this.liveContainerScrolls.set(containerId, {
      top: Math.max(0, Math.round(target.scrollTop)),
      left: Math.max(0, Math.round(target.scrollLeft))
    });
    this.scheduleSave();
  };

  private readonly handleBeforeUnload = (): void => {
    this.snapshotMountedContainers();
    this.saveCurrentPosition();
  };

  /**
   * Initializes passive window + nested-container scroll tracking and begins reload restoration
   * if the current navigation is a browser refresh. Safe to call once from `AppComponent.ngOnInit`.
   */
  init(): void {
    if (this.isInitialized || !isPlatformBrowser(this.platformId)) return;
    this.isInitialized = true;

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.handleWindowScroll, { passive: true });
      document.addEventListener('scroll', this.handleCaptureScroll, {
        capture: true,
        passive: true
      });
      window.addEventListener('pagehide', this.handleBeforeUnload);
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    });

    this.attemptReloadRestore();
  }

  /**
   * Cancels any active reload-scroll restoration and resets container tracking on route change.
   */
  cancelPendingRestore(): void {
    this.stopRestorationLoop();
    this.liveContainerScrolls.clear();
  }

  /**
   * Nudges an immediate restoration pass when a dynamically restored modal/panel finishes mounting.
   */
  notifyDynamicViewRestored(): void {
    if (!this.isRestoring || !isPlatformBrowser(this.platformId)) return;
    this.ngZone.runOutsideAngular(() => {
      this.applyRestorationTick();
    });
  }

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
      window.removeEventListener('scroll', this.handleWindowScroll);
      document.removeEventListener('scroll', this.handleCaptureScroll, { capture: true });
      window.removeEventListener('pagehide', this.handleBeforeUnload);
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
  }

  private scheduleSave(): void {
    if (this.saveThrottleTimer !== null) return;
    this.saveThrottleTimer = setTimeout(() => {
      this.saveThrottleTimer = null;
      this.saveCurrentPosition();
    }, SCROLL_SAVE_THROTTLE_MS);
  }

  private getCurrentLocationKey(): string {
    if (typeof window === 'undefined') return '/';
    return `${window.location.pathname}${window.location.search}`;
  }

  private snapshotMountedContainers(): void {
    if (typeof document === 'undefined') return;
    const nodes = document.querySelectorAll<HTMLElement>('[data-restore-scroll]');
    const activeIds = new Set<string>();
    nodes.forEach((el) => {
      const id = el.getAttribute('data-restore-scroll');
      if (!id) return;
      activeIds.add(id);
      const top = Math.max(0, Math.round(el.scrollTop));
      const left = Math.max(0, Math.round(el.scrollLeft));
      if (top > 0 || left > 0) {
        this.liveContainerScrolls.set(id, { top, left });
      } else {
        this.liveContainerScrolls.delete(id);
      }
    });
    for (const id of Array.from(this.liveContainerScrolls.keys())) {
      if (!activeIds.has(id)) {
        this.liveContainerScrolls.delete(id);
      }
    }
  }

  private captureViewportAnchor(): ISavedScrollAnchor | null {
    if (typeof document === 'undefined' || typeof window === 'undefined') return null;
    const anchors = document.querySelectorAll<HTMLElement>('[data-restore-anchor]');
    if (!anchors.length) return null;

    let best: { id: string; offsetTop: number; distance: number } | null = null;
    const viewportHeight = window.innerHeight || 800;

    anchors.forEach((el) => {
      const id = el.getAttribute('data-restore-anchor');
      if (!id) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0 || rect.bottom < 0 || rect.top > viewportHeight) return;
      const distance = Math.abs(rect.top - 80);
      if (!best || distance < best.distance) {
        best = { id, offsetTop: Math.round(rect.top), distance };
      }
    });

    if (!best) return null;
    const matched = best as { id: string; offsetTop: number };
    return { id: matched.id, offsetTop: matched.offsetTop };
  }

  private saveCurrentPosition(): void {
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
    try {
      const x = Math.max(0, Math.round(window.scrollX || window.pageXOffset || 0));
      const y = Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0));
      const containers: Record<string, ISavedContainerScroll> = {};
      for (const [id, pos] of this.liveContainerScrolls.entries()) {
        if (pos.top > 0 || pos.left > 0) {
          containers[id] = pos;
        }
      }
      const payload: ISavedReloadScrollState = {
        url: this.getCurrentLocationKey(),
        x,
        y,
        anchor: y > 0 ? this.captureViewportAnchor() : null,
        containers: Object.keys(containers).length > 0 ? containers : undefined,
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

      const hasContainers = Boolean(
        parsed.containers && Object.keys(parsed.containers).length > 0
      );
      if (parsed.y <= 0 && parsed.x <= 0 && !hasContainers) return null;

      return {
        url: parsed.url,
        x: Math.max(0, parsed.x),
        y: Math.max(0, parsed.y),
        anchor:
          parsed.anchor &&
          typeof parsed.anchor.id === 'string' &&
          typeof parsed.anchor.offsetTop === 'number'
            ? parsed.anchor
            : null,
        containers: parsed.containers,
        ts: parsed.ts
      };
    } catch {
      return null;
    }
  }

  private attemptReloadRestore(): void {
    if (typeof window === 'undefined') return;
    const saved = this.readSavedPositionForCurrentUrl();
    if (!saved) return;

    const isReload = isBrowserReloadNavigation();
    if (!isReload && Date.now() - saved.ts > 30_000) return;

    this.targetX = saved.x;
    this.targetY = saved.y;
    this.targetAnchor = saved.anchor ?? null;
    this.windowStableFrames = 0;
    this.windowRestored = saved.x <= 0 && saved.y <= 0;

    this.pendingContainers.clear();
    if (saved.containers) {
      for (const [id, pos] of Object.entries(saved.containers)) {
        if (pos && (pos.top > 0 || pos.left > 0)) {
          this.pendingContainers.set(id, {
            top: Math.max(0, Math.round(pos.top)),
            left: Math.max(0, Math.round(pos.left)),
            stableFrames: 0
          });
        }
      }
    }

    if (this.windowRestored && this.pendingContainers.size === 0) {
      return;
    }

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
      this.applyRestorationTick();

      this.restoreRafId = requestAnimationFrame(() => {
        this.restoreRafId = null;
        this.applyRestorationTick();
      });

      if (typeof ResizeObserver !== 'undefined' && document.body) {
        this.resizeObserver = new ResizeObserver(() => {
          this.applyRestorationTick();
        });
        this.resizeObserver.observe(document.body);
      }

      if (typeof MutationObserver !== 'undefined' && document.body && this.pendingContainers.size > 0) {
        this.mutationObserver = new MutationObserver(() => {
          this.applyRestorationTick();
        });
        this.mutationObserver.observe(document.body, {
          childList: true,
          subtree: true
        });
      }

      this.restoreTimeoutTimer = setTimeout(() => {
        this.applyRestorationTick();
        this.stopRestorationLoop();
      }, RESTORE_TIMEOUT_MS);
    });
  }

  private computeDesiredWindowY(): number {
    if (this.targetAnchor && typeof document !== 'undefined') {
      const escaped =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(this.targetAnchor.id)
          : this.targetAnchor.id.replace(/["\\]/g, '');
      const anchorEl = document.querySelector<HTMLElement>(`[data-restore-anchor="${escaped}"]`);
      if (anchorEl) {
        const rect = anchorEl.getBoundingClientRect();
        if (rect.height > 0) {
          const anchorBasedY = Math.max(
            0,
            Math.round((window.scrollY || 0) + rect.top - this.targetAnchor.offsetTop)
          );
          if (Math.abs(anchorBasedY - this.targetY) <= 900) {
            return anchorBasedY;
          }
        }
      }
    }
    return this.targetY;
  }

  private applyRestorationTick(): void {
    if (!this.isRestoring) return;

    // 1. Restore primary window scroll
    if (!this.windowRestored) {
      const desiredY = this.computeDesiredWindowY();
      try {
        window.scrollTo({
          top: desiredY,
          left: this.targetX,
          behavior: 'instant' as ScrollBehavior
        });
      } catch {
        window.scrollTo(this.targetX, desiredY);
      }

      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const reachedY =
        maxScrollY >= desiredY && Math.abs((window.scrollY || 0) - desiredY) <= 1;
      const reachedX = Math.abs((window.scrollX || 0) - this.targetX) <= 1;

      if (reachedY && reachedX) {
        this.windowStableFrames += 1;
        if (this.windowStableFrames >= STABLE_FRAMES_REQUIRED) {
          this.windowRestored = true;
        }
      } else {
        this.windowStableFrames = 0;
      }
    }

    // 2. Restore any pending nested scrollable divs / modals
    if (this.pendingContainers.size > 0 && typeof document !== 'undefined') {
      for (const [id, state] of Array.from(this.pendingContainers.entries())) {
        const escaped =
          typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(id)
            : id.replace(/["\\]/g, '');
        const el = document.querySelector<HTMLElement>(`[data-restore-scroll="${escaped}"]`);
        if (!el) continue;

        if (this.resizeObserver && !this.observedResizeTargets.has(el)) {
          this.observedResizeTargets.add(el);
          this.resizeObserver.observe(el);
        }

        el.scrollTop = state.top;
        el.scrollLeft = state.left;

        const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
        const reachedTop = maxTop >= state.top && Math.abs(el.scrollTop - state.top) <= 1;
        const reachedLeft = Math.abs(el.scrollLeft - state.left) <= 1;

        if (reachedTop && reachedLeft) {
          state.stableFrames += 1;
          if (state.stableFrames >= STABLE_FRAMES_REQUIRED) {
            this.liveContainerScrolls.set(id, { top: state.top, left: state.left });
            this.pendingContainers.delete(id);
          }
        } else {
          state.stableFrames = 0;
        }
      }
    }

    if (this.windowRestored && this.pendingContainers.size === 0) {
      this.stopRestorationLoop();
    } else if (this.restoreRafId === null && this.windowStableFrames === 1) {
      this.restoreRafId = requestAnimationFrame(() => {
        this.restoreRafId = null;
        this.applyRestorationTick();
      });
    }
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
    this.pendingContainers.clear();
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
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }
    if (this.cleanupCancelListeners) {
      this.cleanupCancelListeners();
      this.cleanupCancelListeners = null;
    }
  }
}
