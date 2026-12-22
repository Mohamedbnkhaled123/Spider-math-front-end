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
});
