import { ApplicationRef, DOCUMENT, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface ViewTransitionRunOptions {
  /**
   * Internal flag used by unit tests to exercise the View Transitions path
   * even when running inside the Karma browser harness.
   */
  readonly forceInTests?: boolean;
}

const FALLBACK_FADE_CLASS = 'spider-view-fade-fallback';
const FALLBACK_DURATION_MS = 500;

@Injectable({
  providedIn: 'root'
})
export class ViewTransitionService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly appRef = inject(ApplicationRef);

  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private isInsideCallback = false;

  /**
   * Executes a state mutation wrapped in a smooth 0.5s crossfade View Transition
   * when supported by the browser and permitted by user motion preferences.
   * Falls back cleanly to a CSS fade or synchronous execution without ever blocking state updates.
   */
  run(updateFn: () => void, options?: ViewTransitionRunOptions): void {
    if (!isPlatformBrowser(this.platformId) || this.isInsideCallback) {
      updateFn();
      return;
    }

    const isTestRunner =
      !options?.forceInTests &&
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { __karma__?: unknown }).__karma__);

    if (isTestRunner || this.prefersReducedMotion() || this.document.hidden) {
      updateFn();
      return;
    }

    if (typeof this.document.startViewTransition === 'function') {
      try {
        const transition = this.document.startViewTransition(() => {
          this.isInsideCallback = true;
          try {
            updateFn();
            try {
              this.appRef.tick();
            } catch {
              // Ignore re-entrant tick if already inside an Angular CD cycle
            }
          } finally {
            this.isInsideCallback = false;
          }
        });
        const swallowAbort = () => {
          // Swallow AbortError when a rapid interaction or route navigation supersedes this transition
        };
        transition?.ready?.catch(swallowAbort);
        transition?.updateCallbackDone?.catch(swallowAbort);
        transition?.finished?.catch(swallowAbort);
        return;
      } catch {
        this.isInsideCallback = false;
        updateFn();
        return;
      }
    }

    updateFn();
    this.triggerCssFallbackFade();
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private triggerCssFallbackFade(): void {
    const body = this.document.body;
    if (!body) return;
    body.classList.remove(FALLBACK_FADE_CLASS);
    void body.offsetWidth;
    body.classList.add(FALLBACK_FADE_CLASS);
    if (this.fallbackTimer !== null) {
      clearTimeout(this.fallbackTimer);
    }
    this.fallbackTimer = setTimeout(() => {
      body.classList.remove(FALLBACK_FADE_CLASS);
      this.fallbackTimer = null;
    }, FALLBACK_DURATION_MS);
  }
}
