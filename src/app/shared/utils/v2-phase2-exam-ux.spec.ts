import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ExamQuestionCardComponent } from '../components/exam-question-card/exam-question-card.component';
import { ExamTimerBadgeComponent } from '../components/exam-timer-badge/exam-timer-badge.component';
import { ExamTelemetryTracker } from './exam-telemetry-tracker.util';
import {
  clearExamStudyToolsState,
  readExamStudyToolsState
} from './exam-study-tools.util';

describe('V2 Phase 2 — Exam UX Upgrades (Cross-Out, Highlighter, Timings & Tab Switches)', () => {
  afterEach(() => {
    clearExamStudyToolsState('test_attempt_p2');
    clearExamStudyToolsState('ephemeral_exam');
  });

  describe('ExamTelemetryTracker', () => {
    it('tracks focused seconds per question and pauses while window is blurred', () => {
      let fakeNow = 1000;
      const tracker = new ExamTelemetryTracker(() => fakeNow);

      tracker.start('telemetry_test_1', 'q1');
      fakeNow += 15_000; // 15s on q1
      tracker.setActiveQuestion('q2');
      fakeNow += 8_000; // 8s on q2

      // Away transition pauses active timing
      tracker.recordAwayTransition();
      fakeNow += 30_000; // 30s away -> must NOT be counted on q2
      tracker.recordReturnTransition();
      fakeNow += 4_000; // 4s back on q2 -> total 12s on q2

      tracker.setActiveQuestion('q1');
      fakeNow += 5_000; // 5s more on q1 -> total 20s on q1

      const snapshot = tracker.getSnapshot();
      const map = new Map(snapshot.question_timings.map((t) => [t.question_id, t.time_spent_sec]));
      expect(map.get('q1')).toBe(20);
      expect(map.get('q2')).toBe(12);
      expect(snapshot.tab_switch_count).toBe(1);
      expect(snapshot.last_tab_switch_at).toBeTruthy();

      tracker.stop(true);
    });

    it('deduplicates consecutive blur + visibilitychange into a single tab switch', () => {
      let fakeNow = 5000;
      const tracker = new ExamTelemetryTracker(() => fakeNow);
      tracker.start('telemetry_test_2', 'q1');

      // Simulates window.blur immediately followed by document.hidden visibilitychange
      tracker.recordAwayTransition();
      tracker.recordAwayTransition();
      expect(tracker.getTabSwitchCount()).toBe(1);

      // Return then leave again -> counts as 2nd switch
      tracker.recordReturnTransition();
      tracker.recordAwayTransition();
      expect(tracker.getTabSwitchCount()).toBe(2);

      tracker.stop(true);
    });
  });

  describe('ExamQuestionCardComponent — Cross-Out & Stem Highlighter', () => {
    let fixture: ComponentFixture<ExamQuestionCardComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ExamQuestionCardComponent],
        providers: [provideRouter([])]
      }).compileComponents();

      fixture = TestBed.createComponent(ExamQuestionCardComponent);
      fixture.componentRef.setInput('questionId', '65f000000000000000000001');
      fixture.componentRef.setInput('questionType', 'MCQ');
      fixture.componentRef.setInput('questionText', 'A train travels 120 km in 2 hours. Find speed $v = d/t$.');
      fixture.componentRef.setInput('options', [
        { optionIndex: 0, text: '40 km/h' },
        { optionIndex: 1, text: '60 km/h' },
        { optionIndex: 2, text: '80 km/h' },
        { optionIndex: 3, text: '100 km/h' }
      ]);
      fixture.componentRef.setInput('attemptToolsKey', 'test_attempt_p2');
      fixture.detectChanges();
    });

    it('crosses out and dims MCQ options without triggering selection, and allows un-crossing + selection', () => {
      const selectedSpy = jasmine.createSpy('optionSelected');
      const clearedSpy = jasmine.createSpy('optionCleared');
      fixture.componentInstance.optionSelected.subscribe(selectedSpy);
      fixture.componentInstance.optionCleared.subscribe(clearedSpy);

      const crossBtns = fixture.nativeElement.querySelectorAll(
        '[data-testid="exam-mcq-crossout-btn"]'
      ) as NodeListOf<HTMLButtonElement>;
      const optionCards = fixture.nativeElement.querySelectorAll(
        '[data-testid="exam-mcq-option"]'
      ) as NodeListOf<HTMLElement>;

      expect(crossBtns.length).toBe(4);

      // Click cross-out on option A (index 0)
      crossBtns[0].click();
      fixture.detectChanges();
      expect(selectedSpy).not.toHaveBeenCalled();
      expect(optionCards[0].getAttribute('data-crossed-out')).toBe('true');

      // Persisted in client-side attempt state
      const persisted = readExamStudyToolsState('test_attempt_p2');
      expect(persisted.crossedOutOptions['65f000000000000000000001']).toEqual([0]);

      // Un-cross option A
      crossBtns[0].click();
      fixture.detectChanges();
      expect(optionCards[0].getAttribute('data-crossed-out')).toBe('false');

      // Select option A normally after un-crossing
      optionCards[0].click();
      fixture.detectChanges();
      expect(selectedSpy).toHaveBeenCalledWith(0);

      // Crossing out a currently selected option clears selection
      fixture.componentRef.setInput('selectedOptionIndex', 0);
      fixture.detectChanges();
      crossBtns[0].click();
      fixture.detectChanges();
      expect(clearedSpy).toHaveBeenCalled();
    });

    it('draws a full continuous strike-through overlay bar across badge and math formula options', () => {
      fixture.componentRef.setInput('options', [
        { optionIndex: 0, text: '$2n$' },
        { optionIndex: 1, text: '$n+2$' }
      ]);
      fixture.detectChanges();

      const crossBtn = fixture.nativeElement.querySelector(
        '[data-testid="exam-mcq-crossout-btn"]'
      ) as HTMLButtonElement;
      crossBtn.click();
      fixture.detectChanges();

      const optionContent = fixture.nativeElement.querySelector(
        '.mcq-option-content'
      ) as HTMLElement;
      expect(optionContent).toBeTruthy();
      expect(optionContent.classList.contains('mcq-option-content--crossed')).toBeTrue();

      const afterStyle = window.getComputedStyle(optionContent, '::after');
      expect(afterStyle.position).toBe('absolute');
      expect(afterStyle.height).toBe('2px');
      expect(afterStyle.pointerEvents).toBe('none');
      expect(afterStyle.content).not.toBe('none');
    });

    it('highlights and clears words in the question stem while preserving math tokens', () => {
      const toggleBtn = fixture.nativeElement.querySelector(
        '[data-testid="exam-highlighter-toggle-btn"]'
      ) as HTMLButtonElement;
      expect(toggleBtn).toBeTruthy();

      // Enable highlighter mode
      toggleBtn.click();
      fixture.detectChanges();

      const words = fixture.nativeElement.querySelectorAll(
        '[data-testid="exam-stem-word"]'
      ) as NodeListOf<HTMLElement>;
      expect(words.length).toBeGreaterThan(3);

      // Highlight first word
      words[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      fixture.detectChanges();
      expect(words[0].getAttribute('data-highlighted')).toBe('true');

      // Clear highlights button appears and clears
      const clearBtn = fixture.nativeElement.querySelector(
        '[data-testid="exam-highlighter-clear-btn"]'
      ) as HTMLButtonElement;
      expect(clearBtn).toBeTruthy();
      clearBtn.click();
      fixture.detectChanges();
      expect(words[0].getAttribute('data-highlighted')).toBe('false');
    });
  });

  describe('ExamTimerBadgeComponent — Visibility Toggle Verification', () => {
    it('supports hiding and showing the countdown timer consistently', async () => {
      await TestBed.configureTestingModule({
        imports: [ExamTimerBadgeComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(ExamTimerBadgeComponent);
      fixture.componentRef.setInput('formattedTime', '14:20');
      fixture.componentRef.setInput('isVisible', true);
      fixture.componentRef.setInput('allowToggle', true);
      fixture.detectChanges();

      const toggledSpy = jasmine.createSpy('visibilityToggled');
      fixture.componentInstance.visibilityToggled.subscribe(toggledSpy);

      const toggleBtn = fixture.nativeElement.querySelector(
        '[data-testid="exam-timer-toggle-btn"]'
      ) as HTMLButtonElement;
      expect(toggleBtn).toBeTruthy();
      toggleBtn.click();
      expect(toggledSpy).toHaveBeenCalledWith(false);
    });
  });
});
