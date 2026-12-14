import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ComingSoonModalComponent } from './coming-soon-modal/coming-soon-modal.component';
import { ScheduleAlarmPickerComponent } from './schedule-alarm-picker/schedule-alarm-picker.component';
import { YoutubeSolutionModalComponent } from './youtube-solution-modal/youtube-solution-modal.component';
import {
  ExamTimerBadgeComponent,
  ExamTimerUrgencyState
} from './exam-timer-badge/exam-timer-badge.component';
import {
  ExamQuestionCardComponent,
  ExamQuestionCardType,
  IExamQuestionOption
} from './exam-question-card/exam-question-card.component';
import {
  EnrolledUnitCardComponent,
  IEnrolledUnitCardData
} from './enrolled-unit-card/enrolled-unit-card.component';
import { ProtectedYoutubePlayerComponent } from './protected-youtube-player/protected-youtube-player.component';
import { FloatingDragController } from './math-virtual-keyboard/floating-drag-controller.util';

@Component({
  standalone: true,
  imports: [ExamQuestionCardComponent],
  template: `
    <app-exam-question-card
      [questionId]="questionId()"
      [questionIndex]="0"
      [totalQuestions]="3"
      [questionType]="questionType()"
      [questionText]="'2 + 2 = ?'"
      [points]="5"
      [options]="options()"
      [selectedOptionIndex]="selectedOption()"
      [textAnswer]="textAnswer()"
      [uploadedImageUrls]="uploadedImages()"
      [requiresDesmos]="true"
      [moduleLabel]="'Module 1'"
      [allowSupplementaryMcqPhoto]="true"
      [allowEssayTextNote]="true"
      [warningMessage]="warning()"
      (optionSelected)="lastOption = $event"
      (optionCleared)="clearedCount = clearedCount + 1"
      (textAnswerChanged)="lastText = $event"
      (photoRemoved)="lastRemovedPhoto = $event"
    >
      <div cardFooter data-testid="projected-footer">Footer Actions</div>
    </app-exam-question-card>
  `
})
class ExamQuestionCardHostComponent {
  readonly questionId = signal('q_1');
  readonly questionType = signal<ExamQuestionCardType>('MCQ');
  readonly options = signal<IExamQuestionOption[]>([
    { optionIndex: 0, text: '3' },
    { optionIndex: 1, text: '4' }
  ]);
  readonly selectedOption = signal<number | undefined>(undefined);
  readonly textAnswer = signal('');
  readonly uploadedImages = signal<string[]>([]);
  readonly warning = signal<string | null>(null);

  lastOption: number | null = null;
  clearedCount = 0;
  lastText: string | null = null;
  lastRemovedPhoto: string | null = null;
}

describe('Phase 3 Reusable Shared Components (Contract & Behavior Verification)', () => {
  describe('ComingSoonModalComponent', () => {
    let fixture: ComponentFixture<ComingSoonModalComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ComingSoonModalComponent]
      }).compileComponents();
      fixture = TestBed.createComponent(ComingSoonModalComponent);
    });

    afterEach(() => {
      fixture?.destroy();
    });

    it('renders nothing when closed, portals centered !max-w-md modal & toast to document.body when open, and emits closed on dismiss actions', () => {
      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      expect(document.querySelector('[data-testid="coming-soon-backdrop"]')).toBeNull();

      let closeCount = 0;
      fixture.componentInstance.closed.subscribe(() => closeCount++);

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('title', 'وحدة التفاضل المتقدم');
      fixture.componentRef.setInput('toastMessage', 'قريباً جداً');
      fixture.detectChanges();

      const backdrop = document.querySelector('[data-testid="coming-soon-backdrop"]') as HTMLElement | null;
      const card = backdrop?.querySelector('.spider-rim-glass-card') as HTMLElement | null;
      expect(backdrop).toBeTruthy();
      expect(backdrop?.parentElement).toBe(document.body);
      expect(card?.classList.contains('!max-w-md')).toBeTrue();
      expect(document.querySelector('[data-testid="coming-soon-title"]')?.textContent)
        .toContain('وحدة التفاضل المتقدم');
      expect(document.querySelector('[data-testid="coming-soon-toast"]')?.textContent)
        .toContain('قريباً جداً');

      // Clicking inside dialog card must NOT close modal
      card?.click();
      expect(closeCount).toBe(0);

      // Clicking confirm button emits closed
      (document.querySelector('[data-testid="coming-soon-confirm-btn"]') as HTMLElement).click();
      expect(closeCount).toBe(1);

      // Pressing Escape while open emits closed
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeCount).toBe(2);
    });
  });

  describe('ScheduleAlarmPickerComponent Responsive & Portal', () => {
    let fixture: ComponentFixture<ScheduleAlarmPickerComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ScheduleAlarmPickerComponent]
      }).compileComponents();
      fixture = TestBed.createComponent(ScheduleAlarmPickerComponent);
      fixture.detectChanges();
    });

    afterEach(() => {
      fixture?.destroy();
    });

    it('portals overlay to document.body and uses md breakpoint for 2-column responsive layout (<=1023px safe)', () => {
      fixture.componentInstance.openPicker();
      fixture.detectChanges();

      const overlay = document.body.querySelector('.z-layer-submodal[role="dialog"]') as HTMLElement | null;
      expect(overlay).toBeTruthy();
      expect(overlay?.parentElement).toBe(document.body);

      const card = overlay?.querySelector('.md\\:max-w-2xl');
      const gridBody = overlay?.querySelector('.md\\:grid-cols-12');
      expect(card).toBeTruthy();
      expect(gridBody).toBeTruthy();
      expect(overlay?.querySelector('.lg\\:grid-cols-12')).toBeNull();
    });
  });

  describe('YoutubeSolutionModalComponent', () => {
    let fixture: ComponentFixture<YoutubeSolutionModalComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [YoutubeSolutionModalComponent]
      }).compileComponents();
      fixture = TestBed.createComponent(YoutubeSolutionModalComponent);
    });

    it('renders privacy-enhanced video iframe for YouTube video URLs and post card for community posts', () => {
      fixture.componentRef.setInput('url', 'https://youtu.be/AOtzdDq7vrI');
      fixture.componentRef.setInput('title', 'شرح المسألة 1');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="youtube-video-container"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-post-container"]')).toBeNull();
      expect(fixture.componentInstance.resolvedSolution()?.type).toBe('VIDEO');

      fixture.componentRef.setInput('url', 'https://www.youtube.com/post/UgkxExamplePost');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="youtube-post-container"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-video-container"]')).toBeNull();
      expect(fixture.componentInstance.resolvedSolution()?.type).toBe('POST');

      let closed = false;
      fixture.componentInstance.closed.subscribe(() => (closed = true));
      (fixture.nativeElement.querySelector('[data-testid="youtube-solution-close-btn"]') as HTMLElement).click();
      expect(closed).toBeTrue();
    });

    it('stays hidden when url is null or isOpen is false', () => {
      fixture.componentRef.setInput('url', null);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-solution-backdrop"]')).toBeNull();

      fixture.componentRef.setInput('url', 'https://youtu.be/AOtzdDq7vrI');
      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-solution-backdrop"]')).toBeNull();
    });

    it('rejects unsafe javascript: and data: URLs without creating an untrusted iframe', () => {
      fixture.componentRef.setInput('url', 'javascript:alert(1)');
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(fixture.componentInstance.resolvedSolution()?.type).toBe('POST');
      expect(fixture.componentInstance.resolvedSolution()?.embedUrl).toBeNull();
      expect(fixture.nativeElement.querySelector('iframe')).toBeNull();

      fixture.componentRef.setInput('url', 'data:text/html,<script>alert(1)</script>');
      fixture.detectChanges();
      expect(fixture.componentInstance.resolvedSolution()?.embedUrl).toBeNull();
      expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    });
  });

  describe('ExamTimerBadgeComponent', () => {
    let fixture: ComponentFixture<ExamTimerBadgeComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ExamTimerBadgeComponent]
      }).compileComponents();
      fixture = TestBed.createComponent(ExamTimerBadgeComponent);
    });

    it('applies urgency styling classes and emits visibilityToggled when toggled', () => {
      const states: Array<{ urgency: ExamTimerUrgencyState; expectedClass: string }> = [
        { urgency: 'CALM', expectedClass: 'border-surface-border' },
        { urgency: 'WARNING', expectedClass: 'border-amber-400' },
        { urgency: 'ORANGE_WARNING', expectedClass: 'animate-pulse' },
        { urgency: 'CRITICAL', expectedClass: 'animate-timer-urgency' },
        { urgency: 'EXPIRED', expectedClass: 'border-rose-500' }
      ];

      for (const s of states) {
        fixture.componentRef.setInput('formattedTime', '01:05');
        fixture.componentRef.setInput('urgencyState', s.urgency);
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();

        const badge = fixture.nativeElement.querySelector('[data-testid="exam-timer-display"]') as HTMLElement;
        expect(badge.textContent).toContain('01:05');
        expect(badge.classList.contains(s.expectedClass)).toBeTrue();
      }

      let emittedVisibility: boolean | null = null;
      fixture.componentInstance.visibilityToggled.subscribe((v) => (emittedVisibility = v));

      (fixture.nativeElement.querySelector('[data-testid="exam-timer-toggle-btn"]') as HTMLElement).click();
      expect(emittedVisibility as boolean | null).toBe(false);

      fixture.componentRef.setInput('isVisible', false);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-timer-display"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-timer-hidden-chip"]')).toBeTruthy();
    });
  });

  describe('ExamQuestionCardComponent', () => {
    let fixture: ComponentFixture<ExamQuestionCardHostComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ExamQuestionCardHostComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();
      fixture = TestBed.createComponent(ExamQuestionCardHostComponent);
      fixture.detectChanges();
    });

    it('renders MCQ options without solution photo uploader, emits optionSelected/optionCleared, and projects cardFooter', () => {
      expect(fixture.nativeElement.querySelector('[data-testid="exam-mcq-section"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('app-image-compressor-uploader')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-question-desmos-badge"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="projected-footer"]')?.textContent)
        .toContain('Footer Actions');

      const opts = fixture.nativeElement.querySelectorAll('[data-testid="exam-mcq-option"]');
      expect(opts.length).toBe(2);
      (opts[1] as HTMLElement).click();
      expect(fixture.componentInstance.lastOption).toBe(1);

      fixture.componentInstance.selectedOption.set(1);
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('[data-testid="exam-clear-option-btn"]') as HTMLElement).click();
      expect(fixture.componentInstance.clearedCount).toBe(1);
    });

    it('renders INPUT_TEXT branch and emits textAnswerChanged on input', () => {
      fixture.componentInstance.questionType.set('INPUT_TEXT');
      fixture.detectChanges();

      const inputEl = fixture.nativeElement.querySelector('[data-testid="exam-input-text"]') as HTMLInputElement;
      expect(inputEl).toBeTruthy();
      inputEl.value = '42';
      inputEl.dispatchEvent(new Event('input'));
      expect(fixture.componentInstance.lastText).toBe('42');
    });

    it('renders ESSAY branch with uploaded thumbnails, photo removal, optional text note, and warning banner', () => {
      fixture.componentInstance.questionType.set('ESSAY_PHOTO');
      fixture.componentInstance.uploadedImages.set(['https://cdn.example/sol1.webp']);
      fixture.componentInstance.warning.set('يرجى إرفاق الحل قبل التسليم');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="exam-essay-section"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-essay-text"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-warning-banner"]')?.textContent)
        .toContain('يرجى إرفاق الحل قبل التسليم');

      (fixture.nativeElement.querySelector('[data-testid="exam-remove-photo-btn"]') as HTMLElement).click();
      expect(fixture.componentInstance.lastRemovedPhoto).toBe('https://cdn.example/sol1.webp');
    });
  });

  describe('EnrolledUnitCardComponent', () => {
    let fixture: ComponentFixture<EnrolledUnitCardComponent>;

    const sampleUnit: IEnrolledUnitCardData = {
      id: 'unit_calc_1',
      titleAr: 'وحدة التفاضل الأولى',
      titleEn: 'Calculus Unit 1',
      watchPercentage: 75,
      completedLectures: 3,
      totalLectures: 4,
      isExpired: false,
      accessScope: 'ASSESSMENTS_ONLY',
      lectures: [
        {
          id: 'lec_1',
          order: 1,
          titleAr: 'الاشتقاق الضمني',
          titleEn: 'Implicit Differentiation',
          videoDurationSec: 125,
          watchPercentage: 100,
          isCompleted: true
        }
      ]
    };

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [EnrolledUnitCardComponent],
        providers: [provideRouter([])]
      }).compileComponents();
      fixture = TestBed.createComponent(EnrolledUnitCardComponent);
    });

    it('displays unit progress, badges, expandable lectures, and prevents toggle click from bubbling to cardClicked', () => {
      fixture.componentRef.setInput('unit', sampleUnit);
      fixture.componentRef.setInput('expiryLabel', 'باقي 20 يوم');
      fixture.componentRef.setInput('isEmpty', true);
      fixture.componentRef.setInput('isExpanded', false);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-watch-pct"]')?.textContent?.trim())
        .toBe('75%');
      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-lectures-count"]')?.textContent?.trim())
        .toBe('3 / 4');
      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-soon-badge"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-assessments-only-badge"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-lectures-list"]')).toBeNull();

      let cardClicks = 0;
      let toggledUnitId: string | null = null;
      fixture.componentInstance.cardClicked.subscribe(() => cardClicks++);
      fixture.componentInstance.toggleLectures.subscribe((id) => (toggledUnitId = id));

      (fixture.nativeElement.querySelector('[data-testid="enrolled-unit-toggle-lectures"]') as HTMLElement).click();
      expect(toggledUnitId as string | null).toBe('unit_calc_1');
      expect(cardClicks).toBe(0);

      fixture.componentRef.setInput('isExpanded', true);
      fixture.detectChanges();
      const listEl = fixture.nativeElement.querySelector('[data-testid="enrolled-unit-lectures-list"]') as HTMLElement;
      expect(listEl).toBeTruthy();
      expect(listEl.textContent).toContain('2:05');
      expect(listEl.querySelectorAll('a').length).toBeGreaterThan(0);

      // Read-only parent mode removes interactive links and disables cardClicked emission
      fixture.componentRef.setInput('isInteractive', false);
      fixture.detectChanges();
      expect(listEl.querySelectorAll('a').length).toBe(0);
      (fixture.nativeElement.querySelector('[data-testid="enrolled-unit-card"]') as HTMLElement).click();
      expect(cardClicks).toBe(0);
    });

    it('clamps out-of-range watchPercentage values to [0, 100]', () => {
      fixture.componentRef.setInput('unit', { ...sampleUnit, watchPercentage: 145 });
      fixture.detectChanges();
      expect(fixture.componentInstance.clampedWatchPercentage()).toBe(100);

      fixture.componentRef.setInput('unit', { ...sampleUnit, watchPercentage: -15 });
      fixture.detectChanges();
      expect(fixture.componentInstance.clampedWatchPercentage()).toBe(0);
    });

    it('paginates lectures over 5 items, shows عرض أقل in Arabic when expanded, and removes duplicate blue PDF badge', () => {
      const pdfLectures = Array.from({ length: 12 }, (_, idx) => ({
        id: `pdf_${idx + 1}`,
        order: idx + 1,
        titleAr: `Model ${idx + 1}`,
        titleEn: `Model ${idx + 1}`,
        hasVideo: false,
        hasPdf: true,
        videoDurationSec: 0,
        watchPercentage: 0,
        isCompleted: false
      }));

      fixture.componentRef.setInput('unit', {
        ...sampleUnit,
        completedLectures: 0,
        totalLectures: 12,
        lectures: pdfLectures
      });
      fixture.componentRef.setInput('isExpanded', true);
      fixture.componentRef.setInput('isInteractive', true);
      fixture.detectChanges();

      // Arabic toggle button says عرض أقل instead of طي
      const toggleEl = fixture.nativeElement.querySelector('[data-testid="enrolled-unit-toggle-lectures"]') as HTMLElement;
      expect(toggleEl.textContent).toContain('عرض أقل');
      expect(toggleEl.textContent).not.toContain('طي');

      // Initially renders 5 rows + Show More button
      const listEl = fixture.nativeElement.querySelector('[data-testid="enrolled-unit-lectures-list"]') as HTMLElement;
      const rows = Array.from(listEl.querySelectorAll('.animate-fade-slide-up')) as HTMLElement[];
      expect(rows.length).toBe(5);
      expect(listEl.querySelectorAll('a[href]').length).toBeGreaterThan(0);
      expect(listEl.querySelectorAll('[class*="sky-500"]').length).toBe(0);
      // Exactly 1 paper icon per row (gold action link), never duplicated twice per row
      expect(rows.every((row) => row.querySelectorAll('app-icon').length === 1)).toBeTrue();

      let cardClicks = 0;
      fixture.componentInstance.cardClicked.subscribe(() => cardClicks++);
      const seeMoreBtn = listEl.querySelector('[data-testid="enrolled-unit-see-more-btn"]') as HTMLButtonElement;
      expect(seeMoreBtn).toBeTruthy();
      seeMoreBtn.click();
      fixture.detectChanges();

      expect(cardClicks).toBe(0);
      expect(listEl.querySelectorAll('.animate-fade-slide-up').length).toBe(10);
      const showLessBtn = listEl.querySelector('[data-testid="enrolled-unit-show-less-btn"]') as HTMLButtonElement;
      expect(showLessBtn).toBeTruthy();
      showLessBtn.click();
      fixture.detectChanges();
      expect(listEl.querySelectorAll('.animate-fade-slide-up').length).toBe(5);

      // Read-only parent mode shows single gold PDF pill per row without sky background
      fixture.componentRef.setInput('isInteractive', false);
      fixture.detectChanges();
      const readOnlyRows = Array.from(listEl.querySelectorAll('.animate-fade-slide-up')) as HTMLElement[];
      expect(listEl.querySelectorAll('[class*="sky-500"]').length).toBe(0);
      expect(readOnlyRows.every((row) => row.querySelectorAll('app-icon').length === 1)).toBeTrue();
    });
  });

  describe('Phase 3 Decomposed Helper & Lifecycle Invariants', () => {
    it('ProtectedYoutubePlayerComponent does not mount a zombie YT.Player if destroyed before API ready', async () => {
      const originalYT = (window as any).YT;
      const originalCallback = (window as any).onYouTubeIframeAPIReady;
      const playerCtor = jasmine.createSpy('YT.Player');
      (window as any).YT = undefined;

      await TestBed.configureTestingModule({
        imports: [ProtectedYoutubePlayerComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      try {
        const fixture = TestBed.createComponent(ProtectedYoutubePlayerComponent);
        fixture.componentRef.setInput('encryptedVideoId', 'AOtzdDq7vrI');
        fixture.detectChanges();

        // Destroy component BEFORE YouTube IFrame API becomes ready
        fixture.destroy();

        (window as any).YT = { Player: playerCtor };
        (window as any).onYouTubeIframeAPIReady?.();

        expect(playerCtor).not.toHaveBeenCalled();
      } finally {
        (window as any).YT = originalYT;
        (window as any).onYouTubeIframeAPIReady = originalCallback;
      }
    });

    it('FloatingDragController resets dragging state cleanly on destroy()', () => {
      const ctrl = new FloatingDragController();
      const box = document.createElement('div');
      spyOn(box, 'getBoundingClientRect').and.returnValue({
        left: 100,
        top: 120,
        width: 320,
        height: 240,
        right: 420,
        bottom: 360,
        x: 100,
        y: 120,
        toJSON: () => ({})
      });

      const downEvt = new PointerEvent('pointerdown', {
        button: 0,
        pointerType: 'mouse',
        clientX: 150,
        clientY: 160
      });
      ctrl.start(downEvt, box);
      expect(ctrl.isDragging()).toBeTrue();

      ctrl.destroy();
      expect(ctrl.isDragging()).toBeFalse();
    });
  });
});
