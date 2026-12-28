export type ExamTimeWindowState = 'UPCOMING' | 'EXPIRED' | 'OPEN';

export interface IExamTimeWindowRef {
  readonly availableFrom?: string | Date | null;
  readonly availableUntil?: string | Date | null;
}

const MAX_SETTIMEOUT_DELAY_MS = 2_147_483_647;
const TRANSITION_SAFETY_BUFFER_MS = 150;
export const DEFAULT_WINDOW_POLL_INTERVAL_MS = 15_000;
export const DEFAULT_RESUME_REFRESH_COOLDOWN_MS = 120_000;

export interface IExamWindowWatcherOptions {
  readonly onEvaluate: () => void;
  readonly onSilentRefresh?: () => void;
  readonly pollIntervalMs?: number;
  readonly resumeRefreshCooldownMs?: number;
  readonly nowProvider?: () => number;
  readonly documentRef?: Document | null;
  readonly windowRef?: Window | null;
}

export interface IExamWindowWatcher {
  schedule(windows: ReadonlyArray<IExamTimeWindowRef>, authoritativeNowMs: number): void;
  markFreshServerSync(localNowMs?: number): void;
  clearTimers(): void;
  destroy(): void;
}

/**
 * Computes `serverNowMs - localNowMs` so clients with skewed device clocks can
 * evaluate exam open/close windows against authoritative server time.
 * Returns null if `serverNow` is missing or invalid.
 */
export function computeServerClockOffsetMs(
  serverNow: string | Date | null | undefined,
  localNowMs: number = Date.now()
): number | null {
  if (!serverNow) return null;
  const serverMs = serverNow instanceof Date ? serverNow.getTime() : new Date(serverNow).getTime();
  if (!Number.isFinite(serverMs)) return null;
  return serverMs - localNowMs;
}

/**
 * Returns authoritative epoch milliseconds adjusted by the latest known server clock offset.
 */
export function getAuthoritativeNowMs(
  serverClockOffsetMs: number | null | undefined,
  localNowMs: number = Date.now()
): number {
  if (typeof serverClockOffsetMs === 'number' && Number.isFinite(serverClockOffsetMs)) {
    return localNowMs + serverClockOffsetMs;
  }
  return localNowMs;
}

function parseTimestampMs(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Evaluates whether an assessment window is UPCOMING, EXPIRED, or OPEN at `nowMs`.
 * Matches backend boundary semantics exactly (`now < from` -> UPCOMING, `now > until` -> EXPIRED).
 */
export function resolveExamTimeWindowState(
  availableFrom: string | Date | null | undefined,
  availableUntil: string | Date | null | undefined,
  nowMs: number = Date.now()
): ExamTimeWindowState {
  const fromMs = parseTimestampMs(availableFrom);
  if (fromMs !== null && nowMs < fromMs) {
    return 'UPCOMING';
  }
  const untilMs = parseTimestampMs(availableUntil);
  if (untilMs !== null && nowMs > untilMs) {
    return 'EXPIRED';
  }
  return 'OPEN';
}

/**
 * Computes the shortest positive `setTimeout` delay until the next `availableFrom` or
 * `availableUntil` boundary across a list of assessments (with a small buffer so the
 * boundary has passed when the timer fires). Returns null if no future transitions exist.
 */
export function computeNextWindowTransitionDelayMs(
  windows: ReadonlyArray<IExamTimeWindowRef>,
  nowMs: number = Date.now()
): number | null {
  let earliestMs: number | null = null;
  for (const w of windows) {
    const fromMs = parseTimestampMs(w.availableFrom);
    if (fromMs !== null && fromMs > nowMs) {
      earliestMs = earliestMs === null ? fromMs : Math.min(earliestMs, fromMs);
    }
    const untilMs = parseTimestampMs(w.availableUntil);
    if (untilMs !== null && untilMs > nowMs) {
      earliestMs = earliestMs === null ? untilMs : Math.min(earliestMs, untilMs);
    }
  }
  if (earliestMs === null) return null;
  const delay = earliestMs - nowMs + TRANSITION_SAFETY_BUFFER_MS;
  return Math.max(TRANSITION_SAFETY_BUFFER_MS, Math.min(MAX_SETTIMEOUT_DELAY_MS, delay));
}

/**
 * Mobile-resilient exam time-window watcher combining:
 * 1. Exact `setTimeout` until the next `availableFrom`/`availableUntil` transition.
 * 2. Periodic 15s local re-evaluation ONLY while an upcoming/closing transition exists and the page is visible.
 * 3. Instant local re-evaluation + cooldown-gated silent server refresh on `visibilitychange`, `focus`, and `pageshow`
 *    so frozen mobile background timers and teacher schedule updates never leave exams stuck locked.
 */
export function createExamWindowWatcher(
  options: IExamWindowWatcherOptions
): IExamWindowWatcher {
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_WINDOW_POLL_INTERVAL_MS;
  const resumeCooldownMs =
    options.resumeRefreshCooldownMs ?? DEFAULT_RESUME_REFRESH_COOLDOWN_MS;
  const getNow = options.nowProvider ?? (() => Date.now());
  const docRef: Document | null =
    options.documentRef !== undefined
      ? options.documentRef
      : typeof document !== 'undefined'
        ? document
        : null;
  const winRef: Window | null =
    options.windowRef !== undefined
      ? options.windowRef
      : typeof window !== 'undefined'
        ? window
        : null;

  let boundaryTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let hasActiveFutureWindow = false;
  let lastFreshSyncMs = 0;
  let isDestroyed = false;

  const isDocumentVisible = (): boolean => !docRef || docRef.visibilityState !== 'hidden';

  const clearTimers = (): void => {
    if (boundaryTimer !== null) {
      clearTimeout(boundaryTimer);
      boundaryTimer = null;
    }
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const handleResume = (): void => {
    if (isDestroyed || !isDocumentVisible()) return;
    options.onEvaluate();
    if (options.onSilentRefresh && lastFreshSyncMs > 0) {
      const elapsed = getNow() - lastFreshSyncMs;
      if (elapsed >= resumeCooldownMs) {
        lastFreshSyncMs = getNow();
        options.onSilentRefresh();
      }
    }
  };

  const onVisibilityChange = (): void => {
    if (isDestroyed) return;
    if (!isDocumentVisible()) {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      return;
    }
    handleResume();
  };

  const onFocus = (): void => {
    handleResume();
  };

  const onPageShow = (): void => {
    handleResume();
  };

  if (docRef) {
    docRef.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (winRef) {
    winRef.addEventListener('focus', onFocus);
    winRef.addEventListener('pageshow', onPageShow);
  }

  return {
    schedule(windows: ReadonlyArray<IExamTimeWindowRef>, authoritativeNowMs: number): void {
      if (isDestroyed) return;
      clearTimers();
      const delayMs = computeNextWindowTransitionDelayMs(windows, authoritativeNowMs);
      hasActiveFutureWindow = delayMs !== null;
      if (delayMs === null) return;

      boundaryTimer = setTimeout(() => {
        boundaryTimer = null;
        if (!isDestroyed) {
          options.onEvaluate();
        }
      }, delayMs);

      if (pollIntervalMs > 0 && isDocumentVisible()) {
        pollTimer = setInterval(() => {
          if (isDestroyed || !hasActiveFutureWindow || !isDocumentVisible()) return;
          options.onEvaluate();
        }, pollIntervalMs);
      }
    },

    markFreshServerSync(localNowMs?: number): void {
      lastFreshSyncMs = localNowMs ?? getNow();
    },

    clearTimers(): void {
      hasActiveFutureWindow = false;
      clearTimers();
    },

    destroy(): void {
      if (isDestroyed) return;
      isDestroyed = true;
      hasActiveFutureWindow = false;
      clearTimers();
      if (docRef) {
        docRef.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (winRef) {
        winRef.removeEventListener('focus', onFocus);
        winRef.removeEventListener('pageshow', onPageShow);
      }
    }
  };
}
