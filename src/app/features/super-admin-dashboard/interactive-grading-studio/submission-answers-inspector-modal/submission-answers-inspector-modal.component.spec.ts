import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SubmissionAnswersInspectorModalComponent } from './submission-answers-inspector-modal.component';

describe('SubmissionAnswersInspectorModalComponent', () => {
  let fixture: ComponentFixture<SubmissionAnswersInspectorModalComponent>;
  let component: SubmissionAnswersInspectorModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmissionAnswersInspectorModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SubmissionAnswersInspectorModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', false);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should show per-question note input immediately on wrong questions and emit save event', () => {
    const submission = {
      id: 'sub-1',
      studentId: 'stu-1',
      studentName: 'طالب تجريبي',
      haCode: 'HA1001',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_2',
      assessmentId: 'asm-1',
      assessmentTitle: 'اختبار الجبر',
      assessmentType: 'QUIZ' as const,
      attemptNumber: 1,
      totalPoints: 4,
      mcqAutoScore: 2,
      essayManualScore: 0,
      finalTotalScore: 2,
      scorePercentage: 50,
      status: 'PUBLISHED' as const,
      hasEssayQuestions: false,
      submittedAt: '2026-12-22',
      elapsedTimeSec: 120,
      isSuspiciousFastSolve: false,
      clockTamperDetected: false,
      answers: [
        {
          questionId: 'q-wrong',
          questionText: '2 + 2 = ?',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 0,
          isCorrect: false,
          options: ['3', '4'],
          selectedOptionIndex: 0,
          correctOptionIndex: 1,
          teacherNote: 'راجع عملية الجمع'
        },
        {
          questionId: 'q-correct',
          questionText: '5 + 5 = ?',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 2,
          isCorrect: true,
          options: ['10', '12'],
          selectedOptionIndex: 0,
          correctOptionIndex: 0,
          teacherNote: ''
        }
      ]
    };

    const emittedSaves: Array<{ submissionId: string; questionId?: string }> = [];
    component.saveQuestionNoteRequested.subscribe((ev) => {
      emittedSaves.push({ submissionId: ev.submission.id, questionId: ev.question.questionId });
    });

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('submission', submission);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const noteBoxes = el.querySelectorAll('[data-testid="question-teacher-note-box"]');
    expect(noteBoxes.length).toBe(1);

    const expandBtns = el.querySelectorAll('[data-testid="expand-question-note-btn"]');
    expect(expandBtns.length).toBe(1);

    const saveBtn = el.querySelector('[data-testid="save-question-note-btn"]') as HTMLButtonElement;
    expect(saveBtn).toBeTruthy();
    saveBtn.click();

    expect(emittedSaves.length).toBe(1);
    expect(emittedSaves[0]).toEqual({ submissionId: 'sub-1', questionId: 'q-wrong' });
  });

  it('displays the unified step-by-step model answer to the teacher for MCQ and essay questions', () => {
    const submission = {
      id: 'sub-2',
      studentId: 'stu-2',
      studentName: 'سارة',
      haCode: 'HA1002',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_2',
      assessmentId: 'asm-2',
      assessmentTitle: 'اختبار الهندسة',
      assessmentType: 'QUIZ' as const,
      attemptNumber: 1,
      totalPoints: 6,
      mcqAutoScore: 0,
      essayManualScore: 0,
      finalTotalScore: 0,
      scorePercentage: 0,
      status: 'PENDING' as const,
      hasEssayQuestions: true,
      submittedAt: '2026-12-22',
      elapsedTimeSec: 180,
      isSuspiciousFastSolve: false,
      clockTamperDetected: false,
      answers: [
        {
          questionId: 'q-mcq-model',
          questionText: 'مجموع زوايا المثلث = ؟',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 0,
          isCorrect: false,
          options: ['90', '180'],
          selectedOptionIndex: 0,
          correctOptionIndex: 1,
          modelAnswerText: 'مجموع قياسات زوايا المثلث الداخلة يساوي 180 درجة'
        },
        {
          questionId: 'q-essay-model',
          questionText: 'برهن تساوي الزاويتين',
          questionType: 'ESSAY_PHOTO' as const,
          points: 4,
          pointsEarned: 0,
          isCorrect: false,
          isPendingManualGrading: true,
          studentSolutionImages: [{ imageUrl: 'https://cdn.example.com/essay.webp', rotationDeg: 0 }],
          modelAnswerText: 'بما أن الضلعين متساويان إذن زاويتا القاعدة متساويتان'
        }
      ]
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('submission', submission);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const modelBoxes = el.querySelectorAll('[data-testid="question-model-answer-box"]');
    expect(modelBoxes.length).toBe(2);
    expect(el.textContent).toContain('مجموع قياسات زوايا المثلث الداخلة يساوي 180 درجة');
    expect(el.textContent).toContain('بما أن الضلعين متساويان إذن زاويتا القاعدة متساويتان');
    expect(el.querySelector('[data-testid="essay-side-by-side-review"]')).toBeTruthy();
  });

  it('separates manual essay questions above auto-graded questions with filter pills and preserves original numbering', () => {
    const mixedSubmission = {
      id: 'sub-mixed',
      studentId: 'stu-3',
      studentName: 'أحمد',
      haCode: 'HA1003',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PRI_6',
      assessmentId: 'asm-3',
      assessmentTitle: 'اختبار مختلط',
      assessmentType: 'EXAM' as const,
      attemptNumber: 1,
      totalPoints: 12,
      mcqAutoScore: 2,
      essayManualScore: 4,
      finalTotalScore: 6,
      scorePercentage: 50,
      status: 'PENDING' as const,
      hasEssayQuestions: true,
      submittedAt: '2026-12-24',
      elapsedTimeSec: 300,
      isSuspiciousFastSolve: false,
      clockTamperDetected: false,
      answers: [
        {
          questionId: 'q-1-mcq',
          questionText: '1 + 1 = ?',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 2,
          isCorrect: true,
          options: ['1', '2'],
          selectedOptionIndex: 1,
          correctOptionIndex: 1
        },
        {
          questionId: 'q-2-essay-pending',
          questionText: 'أثبت صحة المتطابقة',
          questionType: 'ESSAY_PHOTO' as const,
          points: 5,
          pointsEarned: 0,
          isCorrect: false,
          isPendingManualGrading: true
        },
        {
          questionId: 'q-3-essay-graded',
          questionText: 'اشرح خطوات الحل',
          questionType: 'ESSAY' as const,
          points: 5,
          pointsEarned: 4,
          isCorrect: false,
          isPendingManualGrading: false,
          gradingDecision: 'CUSTOM' as const
        }
      ]
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('submission', mixedSubmission);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="inspector-answer-filter-bar"]')).toBeTruthy();

    const essaySection = el.querySelector('[data-testid="inspector-essay-section"]') as HTMLElement;
    const autoSection = el.querySelector('[data-testid="inspector-auto-section"]') as HTMLElement;
    expect(essaySection).toBeTruthy();
    expect(autoSection).toBeTruthy();
    // Essay section must appear BEFORE auto-graded section in DOM order
    expect(
      essaySection.compareDocumentPosition(autoSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // Original question numbers preserved (#2 and #3 in essay section, #1 in auto section)
    expect(essaySection.textContent).toContain('2');
    expect(essaySection.textContent).toContain('3');
    expect(autoSection.textContent).toContain('1');
    expect(essaySection.querySelectorAll('[data-testid="question-review-card"]').length).toBe(2);
    expect(autoSection.querySelectorAll('[data-testid="question-review-card"]').length).toBe(1);

    // Filter: Needs manual grading only -> shows only the pending essay question
    (el.querySelector('[data-testid="inspector-filter-pending-essay"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="inspector-auto-section"]')).toBeNull();
    expect(el.querySelectorAll('[data-testid="question-review-card"]').length).toBe(1);
    expect(el.textContent).toContain('أثبت صحة المتطابقة');

    // Filter: Auto-graded only -> shows only the MCQ question
    (el.querySelector('[data-testid="inspector-filter-auto"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="inspector-essay-section"]')).toBeNull();
    expect(el.querySelectorAll('[data-testid="question-review-card"]').length).toBe(1);
    expect(el.textContent).toContain('1 + 1 = ?');

    // Switching to an MCQ-only submission resets filter to ALL and hides filter bar
    fixture.componentRef.setInput('submission', {
      ...mixedSubmission,
      id: 'sub-mcq-only',
      hasEssayQuestions: false,
      answers: [mixedSubmission.answers[0]]
    });
    fixture.detectChanges();
    expect(component.answerViewFilter()).toBe('ALL');
    expect(el.querySelector('[data-testid="inspector-answer-filter-bar"]')).toBeNull();
    expect(el.querySelector('[data-testid="inspector-flat-section"]')).toBeTruthy();
  });

  it('filters all mistakes across MCQ, Input Text, and graded essays while excluding ungraded essays', () => {
    const subWithAllTypes = {
      id: 'sub-mistakes',
      studentId: 'stu-4',
      studentName: 'مريم',
      haCode: 'HA1004',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_1',
      assessmentId: 'asm-4',
      assessmentTitle: 'اختبار شامل',
      assessmentType: 'EXAM' as const,
      attemptNumber: 1,
      totalPoints: 14,
      mcqAutoScore: 2,
      essayManualScore: 3,
      finalTotalScore: 5,
      scorePercentage: 36,
      status: 'PENDING' as const,
      hasEssayQuestions: true,
      submittedAt: '2026-12-29',
      elapsedTimeSec: 400,
      isSuspiciousFastSolve: false,
      clockTamperDetected: false,
      answers: [
        {
          questionId: 'q-mcq-ok',
          questionText: 'سؤال اختر صحيح',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 2,
          isCorrect: true,
          options: ['1', '2'],
          selectedOptionIndex: 0,
          correctOptionIndex: 0
        },
        {
          questionId: 'q-mcq-wrong',
          questionText: 'سؤال اختر خاطئ',
          questionType: 'MCQ' as const,
          points: 2,
          pointsEarned: 0,
          isCorrect: false,
          options: ['3', '4'],
          selectedOptionIndex: 0,
          correctOptionIndex: 1
        },
        {
          questionId: 'q-input-wrong',
          questionText: 'سؤال إكمال خاطئ',
          questionType: 'INPUT_TEXT' as const,
          points: 2,
          pointsEarned: 0,
          isCorrect: false,
          studentTextAnswer: '7',
          acceptedAnswers: ['8']
        },
        {
          questionId: 'q-essay-pending',
          questionText: 'سؤال مقالي بانتظار التصحيح',
          questionType: 'ESSAY_PHOTO' as const,
          points: 4,
          pointsEarned: 0,
          isCorrect: false,
          isPendingManualGrading: true
        },
        {
          questionId: 'q-essay-partial',
          questionText: 'سؤال مقالي ناقص الدرجة',
          questionType: 'ESSAY' as const,
          points: 4,
          pointsEarned: 3,
          isCorrect: false,
          isPendingManualGrading: false,
          gradingDecision: 'CUSTOM' as const
        }
      ]
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('submission', subWithAllTypes);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const mistakesBtn = el.querySelector('[data-testid="inspector-filter-mistakes"]') as HTMLButtonElement;
    expect(mistakesBtn).toBeTruthy();
    // Must include wrong MCQ + wrong INPUT_TEXT + partial graded essay (3), excluding pending essay & correct MCQ
    expect(mistakesBtn.textContent).toContain('(3)');

    mistakesBtn.click();
    fixture.detectChanges();

    const mistakesSection = el.querySelector('[data-testid="inspector-mistakes-section"]') as HTMLElement;
    expect(mistakesSection).toBeTruthy();
    expect(mistakesSection.querySelectorAll('[data-testid="question-review-card"]').length).toBe(3);
    expect(mistakesSection.textContent).toContain('سؤال اختر خاطئ');
    expect(mistakesSection.textContent).toContain('سؤال إكمال خاطئ');
    expect(mistakesSection.textContent).toContain('سؤال مقالي ناقص الدرجة');
    expect(mistakesSection.textContent).not.toContain('سؤال مقالي بانتظار التصحيح');
    expect(mistakesSection.textContent).not.toContain('سؤال اختر صحيح');

    // MCQ-only submission with mistakes must also show the filter bar with All + Mistakes
    fixture.componentRef.setInput('submission', {
      ...subWithAllTypes,
      id: 'sub-mcq-only-with-mistake',
      hasEssayQuestions: false,
      status: 'PUBLISHED' as const,
      answers: [subWithAllTypes.answers[0], subWithAllTypes.answers[1]]
    });
    fixture.detectChanges();

    expect(component.answerViewFilter()).toBe('ALL');
    expect(el.querySelector('[data-testid="inspector-answer-filter-bar"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="inspector-filter-essay"]')).toBeNull();
    const mcqMistakesBtn = el.querySelector('[data-testid="inspector-filter-mistakes"]') as HTMLButtonElement;
    expect(mcqMistakesBtn).toBeTruthy();
    expect(mcqMistakesBtn.textContent).toContain('(1)');

    mcqMistakesBtn.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-testid="question-review-card"]').length).toBe(1);
    expect(el.textContent).toContain('سؤال اختر خاطئ');
  });

  it('renders student solution image as a non-blocking draggable floating window without a dimmed overlay', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('previewImageUrl', 'https://cdn.example.com/solution-1.webp');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const win = el.querySelector('[data-testid="inspector-floating-image-window"]') as HTMLElement;
    const handle = el.querySelector('[data-testid="inspector-floating-drag-handle"]') as HTMLElement;
    const viewport = el.querySelector('[data-testid="inspector-lightbox-viewport"]') as HTMLElement;
    const closeBtn = el.querySelector('[data-testid="inspector-floating-close-btn"]') as HTMLButtonElement;

    expect(win).toBeTruthy();
    expect(handle).toBeTruthy();
    expect(viewport).toBeTruthy();
    expect(closeBtn).toBeTruthy();
    expect(win.getAttribute('aria-modal')).toBe('false');
    expect(win.classList.contains('inset-0')).toBeFalse();
    expect(win.classList.contains('bg-black/70')).toBeFalse();

    // Drag the floating window inward & downward (direction-aware for RTL/LTR Karma viewport)
    const initialRect = win.getBoundingClientRect();
    const moveX = initialRect.left < window.innerWidth / 2 ? 120 : -120;
    handle.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 200, clientY: 100 }));
    handle.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 200 + moveX, clientY: 160 }));
    handle.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 200 + moveX, clientY: 160 }));
    fixture.detectChanges();

    expect(component.previewDragX()).toBe(moveX);
    expect(component.previewDragY()).toBe(60);
    expect(win.style.transform).toBe(`translate3d(${moveX}px, 60px, 0px)`);

    // Attempt to drag far off the left edge -> MUST clamp so the window stays inside the viewport (>= 8px)
    handle.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, button: 0, pointerType: 'mouse', clientX: 200, clientY: 160 }));
    handle.dispatchEvent(new PointerEvent('pointermove', { pointerId: 5, pointerType: 'mouse', clientX: -600, clientY: 160 }));
    handle.dispatchEvent(new PointerEvent('pointerup', { pointerId: 5, pointerType: 'mouse', clientX: -600, clientY: 160 }));
    fixture.detectChanges();
    expect(win.getBoundingClientRect().left).toBeGreaterThanOrEqual(7);

    // Attempt to drag upward behind the sticky navbar -> MUST clamp at >= 0 (never trapped under header)
    handle.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, button: 0, pointerType: 'mouse', clientX: 200, clientY: 200 }));
    handle.dispatchEvent(new PointerEvent('pointermove', { pointerId: 3, pointerType: 'mouse', clientX: 200, clientY: -400 }));
    handle.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, pointerType: 'mouse', clientX: 200, clientY: -400 }));
    fixture.detectChanges();
    expect(component.previewDragY()).toBeGreaterThanOrEqual(0);

    // Dragging directly from image viewport works when zoom <= 1
    viewport.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 4, button: 0, pointerType: 'mouse', clientX: 200, clientY: 100 }));
    expect(component.isDraggingPreview()).toBeTrue();
    viewport.dispatchEvent(new PointerEvent('pointermove', { pointerId: 4, pointerType: 'mouse', clientX: 200, clientY: 150 }));
    viewport.dispatchEvent(new PointerEvent('pointerup', { pointerId: 4, pointerType: 'mouse', clientX: 200, clientY: 150 }));
    fixture.detectChanges();
    expect(component.previewDragY()).toBe(50);

    // Clicking a button inside the handle must NOT start dragging
    let closedCount = 0;
    component.previewCloseRequested.subscribe(() => closedCount++);
    closeBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, button: 0, pointerType: 'mouse', clientX: 50, clientY: 50, bubbles: true }));
    expect(component.isDraggingPreview()).toBeFalse();
    closeBtn.click();
    expect(closedCount).toBe(1);

    // Pressing Escape closes the floating preview
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedCount).toBe(2);

    // Switching to another solution image resets the drag offset
    fixture.componentRef.setInput('previewImageUrl', 'https://cdn.example.com/solution-2.webp');
    fixture.detectChanges();
    expect(component.previewDragX()).toBe(0);
    expect(component.previewDragY()).toBe(0);

    // Closing the inspector modal automatically hides the preview and emits close request
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
    expect(closedCount).toBe(3);
    expect(el.querySelector('[data-testid="inspector-floating-image-window"]')).toBeNull();
  });
});
