export interface IQuestionTimingEntry {
  question_id: string;
  time_spent_sec: number;
}

export interface IExamTelemetrySnapshot {
  question_timings: IQuestionTimingEntry[];
  tab_switch_count: number;
  last_tab_switch_at: string | null;
}

interface IPersistedTelemetryState {
  timings: Record<string, number>;
  tabSwitchCount: number;
  lastTabSwitchAt: string | null;
}

const TELEMETRY_STORAGE_PREFIX = 'sm_exam_telemetry_v1_';

/**
 * Tracks focused active seconds per question and exam integrity tab switches
 * (`document.visibilitychange` + `window.blur`) with duplicate-event deduplication
 * so a single tab switch never double-increments.
 */
export class ExamTelemetryTracker {
  private attemptKey = '';
  private activeQuestionId: string | null = null;
  private readonly timingsMs = new Map<string, number>();
  private lastTickMs: number | null = null;
  private tabSwitchCount = 0;
  private lastTabSwitchAt: string | null = null;
  private isAway = false;
  private isStarted = false;

  private visibilityHandler: (() => void) | null = null;
  private blurHandler: (() => void) | null = null;
  private focusHandler: (() => void) | null = null;

  constructor(private readonly nowMs: () => number = () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()
  ) {}

  start(attemptKey: string, initialQuestionId?: string | null): void {
    if (!attemptKey) return;
    if (this.isStarted && this.attemptKey === attemptKey) {
      if (initialQuestionId) this.setActiveQuestion(initialQuestionId);
      return;
    }

    this.stop(false);
    this.attemptKey = attemptKey;
    this.timingsMs.clear();
    this.tabSwitchCount = 0;
    this.lastTabSwitchAt = null;
    this.restoreFromStorage(attemptKey);

    this.isAway = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this.activeQuestionId = initialQuestionId ?? null;
    this.lastTickMs = this.isAway ? null : this.nowMs();
    this.isStarted = true;
    this.attachBrowserListeners();
  }

  setActiveQuestion(questionId: string | null): void {
    if (!this.isStarted) return;
    this.flush();
    this.activeQuestionId = questionId || null;
    this.lastTickMs = this.isAway ? null : this.nowMs();
    this.persistToStorage();
  }

  flush(): void {
    if (!this.isStarted || !this.activeQuestionId || this.isAway || this.lastTickMs === null) {
      return;
    }
    const now = this.nowMs();
    const deltaMs = Math.max(0, now - this.lastTickMs);
    if (deltaMs > 0) {
      const prev = this.timingsMs.get(this.activeQuestionId) ?? 0;
      this.timingsMs.set(this.activeQuestionId, prev + deltaMs);
    }
    this.lastTickMs = now;
  }

  recordAwayTransition(): void {
    if (!this.isStarted) return;
    this.flush();
    this.lastTickMs = null;
    if (!this.isAway) {
      this.isAway = true;
      this.tabSwitchCount += 1;
      this.lastTabSwitchAt = new Date().toISOString();
      this.persistToStorage();
    }
  }

  recordReturnTransition(): void {
    if (!this.isStarted) return;
    if (this.isAway) {
      this.isAway = false;
      this.lastTickMs = this.nowMs();
    } else if (this.lastTickMs === null) {
      this.lastTickMs = this.nowMs();
    }
  }

  getTabSwitchCount(): number {
    return this.tabSwitchCount;
  }

  getQuestionSeconds(questionId: string): number {
    this.flush();
    const ms = this.timingsMs.get(questionId) ?? 0;
    return Math.round(ms / 1000);
  }

  getSnapshot(): IExamTelemetrySnapshot {
    this.flush();
    this.persistToStorage();
    const question_timings: IQuestionTimingEntry[] = [];
    for (const [question_id, ms] of this.timingsMs.entries()) {
      const sec = Math.max(0, Math.round(ms / 1000));
      question_timings.push({ question_id, time_spent_sec: sec });
    }
    return {
      question_timings,
      tab_switch_count: this.tabSwitchCount,
      last_tab_switch_at: this.lastTabSwitchAt
    };
  }

  stop(clearStorage: boolean = false): void {
    this.flush();
    if (clearStorage && this.attemptKey) {
      this.clearStorage(this.attemptKey);
    } else if (this.attemptKey && this.isStarted) {
      this.persistToStorage();
    }
    this.detachBrowserListeners();
    this.isStarted = false;
    this.lastTickMs = null;
  }

  private attachBrowserListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.detachBrowserListeners();

    this.visibilityHandler = () => {
      if (document.hidden) {
        this.recordAwayTransition();
      } else {
        this.recordReturnTransition();
      }
    };
    this.blurHandler = () => {
      this.recordAwayTransition();
    };
    this.focusHandler = () => {
      if (!document.hidden) {
        this.recordReturnTransition();
      }
    };

    document.addEventListener('visibilitychange', this.visibilityHandler);
    window.addEventListener('blur', this.blurHandler);
    window.addEventListener('focus', this.focusHandler);
  }

  private detachBrowserListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.blurHandler) {
      window.removeEventListener('blur', this.blurHandler);
      this.blurHandler = null;
    }
    if (this.focusHandler) {
      window.removeEventListener('focus', this.focusHandler);
      this.focusHandler = null;
    }
  }

  private restoreFromStorage(attemptKey: string): void {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      const raw = window.sessionStorage.getItem(`${TELEMETRY_STORAGE_PREFIX}${attemptKey}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<IPersistedTelemetryState>;
      if (parsed && typeof parsed.timings === 'object' && parsed.timings) {
        for (const [qId, ms] of Object.entries(parsed.timings)) {
          if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) {
            this.timingsMs.set(qId, ms);
          }
        }
      }
      if (typeof parsed?.tabSwitchCount === 'number' && parsed.tabSwitchCount > 0) {
        this.tabSwitchCount = Math.floor(parsed.tabSwitchCount);
      }
      if (typeof parsed?.lastTabSwitchAt === 'string') {
        this.lastTabSwitchAt = parsed.lastTabSwitchAt;
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persistToStorage(): void {
    if (!this.attemptKey || typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      const timings: Record<string, number> = {};
      for (const [qId, ms] of this.timingsMs.entries()) {
        timings[qId] = Math.round(ms);
      }
      const payload: IPersistedTelemetryState = {
        timings,
        tabSwitchCount: this.tabSwitchCount,
        lastTabSwitchAt: this.lastTabSwitchAt
      };
      window.sessionStorage.setItem(
        `${TELEMETRY_STORAGE_PREFIX}${this.attemptKey}`,
        JSON.stringify(payload)
      );
    } catch {
      // Ignore storage errors
    }
  }

  private clearStorage(attemptKey: string): void {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      window.sessionStorage.removeItem(`${TELEMETRY_STORAGE_PREFIX}${attemptKey}`);
    } catch {
      // Ignore storage errors
    }
  }
}
