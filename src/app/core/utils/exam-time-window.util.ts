export type ExamTimeWindowState = 'UPCOMING' | 'EXPIRED' | 'OPEN';

export interface IExamTimeWindowRef {
  readonly availableFrom?: string | Date | null;
  readonly availableUntil?: string | Date | null;
}

const MAX_SETTIMEOUT_DELAY_MS = 2_147_483_647;
const TRANSITION_SAFETY_BUFFER_MS = 150;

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
