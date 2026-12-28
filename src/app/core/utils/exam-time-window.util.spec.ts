import {
  computeNextWindowTransitionDelayMs,
  computeServerClockOffsetMs,
  createExamWindowWatcher,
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

  describe('createExamWindowWatcher — Mobile Background Freeze & Resume Simulation', () => {
    beforeEach(() => {
      jasmine.clock().install();
    });

    afterEach(() => {
      jasmine.clock().uninstall();
    });

    it('re-evaluates immediately on visibilitychange/focus after frozen background timer and applies silent refresh cooldown', () => {
      let simulatedNow = new Date('2026-12-28T15:55:00.000Z').getTime();
      const examFromIso = '2026-12-28T16:00:00.000Z';
      const examUntilIso = '2026-12-28T17:00:00.000Z';
      let currentState = resolveExamTimeWindowState(examFromIso, examUntilIso, simulatedNow);
      expect(currentState).toBe('UPCOMING');

      const docListeners = new Map<string, Set<EventListener>>();
      const winListeners = new Map<string, Set<EventListener>>();
      let visState: DocumentVisibilityState = 'visible';

      const fakeDoc = {
        get visibilityState() {
          return visState;
        },
        addEventListener: (ev: string, fn: EventListener) => {
          if (!docListeners.has(ev)) docListeners.set(ev, new Set());
          docListeners.get(ev)!.add(fn);
        },
        removeEventListener: (ev: string, fn: EventListener) => {
          docListeners.get(ev)?.delete(fn);
        }
      } as unknown as Document;

      const fakeWin = {
        addEventListener: (ev: string, fn: EventListener) => {
          if (!winListeners.has(ev)) winListeners.set(ev, new Set());
          winListeners.get(ev)!.add(fn);
        },
        removeEventListener: (ev: string, fn: EventListener) => {
          winListeners.get(ev)?.delete(fn);
        }
      } as unknown as Window;

      let evaluateCount = 0;
      let silentRefreshCount = 0;

      const watcher = createExamWindowWatcher({
        onEvaluate: () => {
          evaluateCount += 1;
          currentState = resolveExamTimeWindowState(examFromIso, examUntilIso, simulatedNow);
        },
        onSilentRefresh: () => {
          silentRefreshCount += 1;
        },
        pollIntervalMs: 15_000,
        resumeRefreshCooldownMs: 120_000,
        nowProvider: () => simulatedNow,
        documentRef: fakeDoc,
        windowRef: fakeWin
      });

      watcher.markFreshServerSync(simulatedNow);
      watcher.schedule([{ availableFrom: examFromIso, availableUntil: examUntilIso }], simulatedNow);

      // 1. Periodic 15s local poll fires while visible and exam is UPCOMING
      jasmine.clock().tick(15_000);
      expect(evaluateCount).toBe(1);
      expect(currentState).toBe('UPCOMING');

      // 2. Student switches to WhatsApp (tab hidden -> poll pauses, mobile OS freezes timers)
      visState = 'hidden';
      docListeners.get('visibilitychange')?.forEach((fn) => fn(new Event('visibilitychange')));
      jasmine.clock().tick(45_000);
      expect(evaluateCount).toBe(1);

      // 3. Student returns 30 seconds later (within 2-min cooldown) -> evaluates locally, NO server spam
      simulatedNow += 30_000;
      visState = 'visible';
      docListeners.get('visibilitychange')?.forEach((fn) => fn(new Event('visibilitychange')));
      expect(evaluateCount).toBe(2);
      expect(silentRefreshCount).toBe(0);

      // 4. Student backgrounds phone until AFTER exam opens (6 minutes later) -> returns -> instant OPEN + 1 silent refresh
      visState = 'hidden';
      docListeners.get('visibilitychange')?.forEach((fn) => fn(new Event('visibilitychange')));
      simulatedNow = new Date('2026-12-28T16:01:00.000Z').getTime();
      visState = 'visible';
      docListeners.get('visibilitychange')?.forEach((fn) => fn(new Event('visibilitychange')));
      expect(currentState).toBe('OPEN');
      expect(silentRefreshCount).toBe(1);

      // 5. Window focus right after resume is throttled by cooldown (no duplicate server request)
      winListeners.get('focus')?.forEach((fn) => fn(new Event('focus')));
      expect(silentRefreshCount).toBe(1);

      // 6. Destroy removes all DOM/window listeners and clears timers cleanly
      watcher.destroy();
      expect(docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
      expect(winListeners.get('focus')?.size ?? 0).toBe(0);
      expect(winListeners.get('pageshow')?.size ?? 0).toBe(0);
    });

    it('does NOT start a 15s polling interval when no future exam transition exists', () => {
      let evaluateCount = 0;
      const nowMs = new Date('2026-12-28T18:00:00.000Z').getTime();
      const watcher = createExamWindowWatcher({
        onEvaluate: () => {
          evaluateCount += 1;
        },
        pollIntervalMs: 15_000,
        documentRef: null,
        windowRef: null
      });

      watcher.schedule([{ availableFrom: null, availableUntil: null }], nowMs);
      jasmine.clock().tick(60_000);
      expect(evaluateCount).toBe(0);
      watcher.destroy();
    });
  });
});
