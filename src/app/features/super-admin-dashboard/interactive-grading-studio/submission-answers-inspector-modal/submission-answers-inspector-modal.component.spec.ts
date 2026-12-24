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
});
