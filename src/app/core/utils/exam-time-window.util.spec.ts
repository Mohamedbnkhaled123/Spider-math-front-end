import {
  computeNextWindowTransitionDelayMs,
  computeServerClockOffsetMs,
  getAuthoritativeNowMs,
  resolveExamTimeWindowState
} from './exam-time-window.util';

describe('exam-time-window.util', () => {
  it('computes server clock offset and adjusts skewed local device clocks accurately', () => {
    // Student phone clock is 10 minutes slow
    const serverIso = '2026-12-23T15:00:05.000Z';
    const localMs = new Date('2026-12-23T14:50:05.000Z').getTime();
    const offset = computeServerClockOffsetMs(serverIso, localMs);

    expect(offset).toBe(10 * 60 * 1000);
    expect(getAuthoritativeNowMs(offset, localMs)).toBe(new Date(serverIso).getTime());
    expect(computeServerClockOffsetMs('invalid', localMs)).toBeNull();
    expect(getAuthoritativeNowMs(null, localMs)).toBe(localMs);
  });

  it('resolves UPCOMING, OPEN, and EXPIRED matching backend boundary semantics', () => {
    const fromIso = '2026-12-23T15:00:00.000Z';
    const untilIso = '2026-12-23T16:00:00.000Z';

    expect(resolveExamTimeWindowState(fromIso, untilIso, new Date('2026-12-23T14:59:59.999Z').getTime())).toBe('UPCOMING');
    expect(resolveExamTimeWindowState(fromIso, untilIso, new Date('2026-12-23T15:00:00.000Z').getTime())).toBe('OPEN');
    expect(resolveExamTimeWindowState(fromIso, untilIso, new Date('2026-12-23T16:00:00.000Z').getTime())).toBe('OPEN');
    expect(resolveExamTimeWindowState(fromIso, untilIso, new Date('2026-12-23T16:00:00.001Z').getTime())).toBe('EXPIRED');
    expect(resolveExamTimeWindowState(null, null, Date.now())).toBe('OPEN');
  });

  it('returns the earliest future transition delay with safety buffer and ignores past timestamps', () => {
    const nowMs = new Date('2026-12-23T14:59:30.000Z').getTime();
    const delay = computeNextWindowTransitionDelayMs(
      [
        { availableFrom: '2026-12-23T14:00:00.000Z', availableUntil: '2026-12-23T15:30:00.000Z' },
        { availableFrom: '2026-12-23T15:00:00.000Z', availableUntil: '2026-12-23T17:00:00.000Z' }
      ],
      nowMs
    );

    expect(delay).toBe(30_150);
    expect(
      computeNextWindowTransitionDelayMs(
        [{ availableFrom: '2026-12-23T14:00:00.000Z', availableUntil: '2026-12-23T14:30:00.000Z' }],
        nowMs
      )
    ).toBeNull();
  });
});
