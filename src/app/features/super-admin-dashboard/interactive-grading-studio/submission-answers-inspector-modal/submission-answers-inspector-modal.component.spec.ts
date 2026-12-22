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
});
