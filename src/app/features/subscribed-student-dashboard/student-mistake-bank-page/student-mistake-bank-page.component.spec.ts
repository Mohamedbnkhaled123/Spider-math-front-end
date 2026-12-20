import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudentMistakeBankPageComponent } from './student-mistake-bank-page.component';
import {
  IMistakeBankResponse,
  IMistakePracticeSessionResponse,
  IMistakeRetakeSubmitResponse
} from '../../../core/services/mistake-bank.models';

describe('StudentMistakeBankPageComponent (V2 Phase 2.2)', () => {
  let fixture: ComponentFixture<StudentMistakeBankPageComponent>;
  let component: StudentMistakeBankPageComponent;
  let httpMock: HttpTestingController;

  const mockBankData: IMistakeBankResponse = {
    summary: {
      totalCount: 2,
      activeCount: 1,
      masteredCount: 1,
      practicedCount: 1,
      totalRetakeAttempts: 1,
      attempt1AccuracyPct: 0,
      retakeMasteryPct: 50,
      retakeImprovementPct: 50
    },
    byAssessment: [
      {
        assessmentId: '65f000000000000000000101',
        titleAr: 'كويز الجبر',
        titleEn: 'Algebra Quiz',
        assessmentType: 'QUIZ',
        unitPackageId: null,
        activeCount: 1,
        masteredCount: 0,
        totalCount: 1
      },
      {
        assessmentId: '65f000000000000000000102',
        titleAr: 'واجب الهندسة',
        titleEn: 'Geometry HW',
        assessmentType: 'HOMEWORK',
        unitPackageId: null,
        activeCount: 0,
        masteredCount: 1,
        totalCount: 1
      }
    ],
    byTopic: [
      { topicKey: 'algebra', nameAr: 'الجبر', nameEn: 'Algebra', activeCount: 1, masteredCount: 0, totalCount: 1 },
      { topicKey: 'geometry', nameAr: 'الهندسة', nameEn: 'Geometry', activeCount: 0, masteredCount: 1, totalCount: 1 }
    ],
    items: [
      {
        mistakeId: '65f000000000000000000201',
        assessmentId: '65f000000000000000000101',
        assessmentTitleAr: 'كويز الجبر',
        assessmentTitleEn: 'Algebra Quiz',
        assessmentType: 'QUIZ',
        unitPackageId: null,
        questionId: '65f000000000000000000301',
        questionType: 'MCQ',
        questionText: 'Solve $2x = 10$',
        questionImageUrl: null,
        options: ['3', '5', '8', '10'],
        points: 2,
        topicKey: 'algebra',
        topicNameAr: 'الجبر',
        topicNameEn: 'Algebra',
        status: 'ACTIVE',
        firstWrongAt: '2026-01-01T10:00:00Z',
        firstWrongAnswer: { selected_option_index: 0 },
        attemptsCount: 0,
        masteredAt: null,
        lastAttemptCorrect: null
      },
      {
        mistakeId: '65f000000000000000000202',
        assessmentId: '65f000000000000000000102',
        assessmentTitleAr: 'واجب الهندسة',
        assessmentTitleEn: 'Geometry HW',
        assessmentType: 'HOMEWORK',
        unitPackageId: null,
        questionId: '65f000000000000000000302',
        questionType: 'INPUT_TEXT',
        questionText: 'Area of square with side 4',
        questionImageUrl: null,
        options: [],
        points: 2,
        topicKey: 'geometry',
        topicNameAr: 'الهندسة',
        topicNameEn: 'Geometry',
        status: 'MASTERED',
        firstWrongAt: '2026-01-02T10:00:00Z',
        firstWrongAnswer: { text_answer: '12' },
        attemptsCount: 1,
        masteredAt: '2026-01-03T10:00:00Z',
        lastAttemptCorrect: true
      }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentMistakeBankPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(StudentMistakeBankPageComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const initReq = httpMock.expectOne(
      (req) => req.url === '/api/v1/student/mistake-bank' && req.params.get('status') === 'ALL'
    );
    initReq.flush({ success: true, data: mockBankData });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('renders summary bar counts and multi-select filters by quiz & math topic', () => {
    expect(
      fixture.nativeElement.querySelector('[data-testid="mistake-summary-active"]')?.textContent?.trim()
    ).toBe('1');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mistake-summary-mastered"]')?.textContent?.trim()
    ).toBe('1');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mistake-summary-improvement"]')?.textContent?.trim()
    ).toBe('+50%');

    expect(component.filteredItems().length).toBe(2);

    component.toggleTopicSelection('algebra');
    fixture.detectChanges();
    expect(component.filteredItems().length).toBe(1);
    expect(component.filteredItems()[0].topicKey).toBe('algebra');

    component.toggleAssessmentSelection('65f000000000000000000102');
    fixture.detectChanges();
    expect(component.filteredItems().length).toBe(0);

    component.clearAllFilters();
    fixture.detectChanges();
    expect(component.filteredItems().length).toBe(2);
  });

  it('starts custom retake, submits answer, displays step-by-step model answer, and refreshes on close', () => {
    component.toggleAssessmentSelection('65f000000000000000000101');
    component.toggleTopicSelection('algebra');
    fixture.detectChanges();

    const startBtn = fixture.nativeElement.querySelector(
      '[data-testid="mistake-bank-start-retake-btn"]'
    ) as HTMLButtonElement;
    startBtn.click();

    const sessionReq = httpMock.expectOne('/api/v1/student/mistake-bank/practice-session');
    expect(sessionReq.request.method).toBe('POST');
    expect(sessionReq.request.body.assessmentIds).toEqual(['65f000000000000000000101']);
    expect(sessionReq.request.body.topicKeys).toEqual(['algebra']);

    const mockSession: IMistakePracticeSessionResponse = {
      sessionId: 'sess-123',
      totalQuestions: 1,
      questions: [
        {
          mistakeId: '65f000000000000000000201',
          assessmentId: '65f000000000000000000101',
          assessmentTitleAr: 'كويز الجبر',
          assessmentTitleEn: 'Algebra Quiz',
          questionId: '65f000000000000000000301',
          questionType: 'MCQ',
          questionText: 'Solve $2x = 10$',
          questionImageUrl: null,
          options: ['3', '5', '8', '10'],
          points: 2,
          topicKey: 'algebra',
          topicNameAr: 'الجبر',
          topicNameEn: 'Algebra',
          status: 'ACTIVE',
          attemptsCount: 0,
          graphCalculator: 'NONE'
        }
      ]
    };
    sessionReq.flush({ success: true, data: mockSession });
    fixture.detectChanges();

    // Select option index 1 ('5') inside ExamQuestionCard
    const optionCards = fixture.nativeElement.querySelectorAll(
      '[data-testid="exam-mcq-option"]'
    ) as NodeListOf<HTMLElement>;
    expect(optionCards.length).toBe(4);
    optionCards[1].click();
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '[data-testid="mistake-retake-submit-btn"]'
    ) as HTMLButtonElement;
    submitBtn.click();

    const submitReq = httpMock.expectOne('/api/v1/student/mistake-bank/submit-retake');
    expect(submitReq.request.method).toBe('POST');
    expect(submitReq.request.body.answers[0].selected_option_index).toBe(1);

    const mockRetakeRes: IMistakeRetakeSubmitResponse = {
      summary: {
        totalAnswered: 1,
        correctCount: 1,
        wrongCount: 0,
        newlyMasteredCount: 1,
        accuracyPercentage: 100,
        attempt1AccuracyPct: 0,
        retakeImprovementPct: 100
      },
      results: [
        {
          mistakeId: '65f000000000000000000201',
          assessmentId: '65f000000000000000000101',
          assessmentTitleAr: 'كويز الجبر',
          assessmentTitleEn: 'Algebra Quiz',
          questionId: '65f000000000000000000301',
          questionType: 'MCQ',
          questionText: 'Solve $2x = 10$',
          questionImageUrl: null,
          options: ['3', '5', '8', '10'],
          points: 2,
          topicKey: 'algebra',
          topicNameAr: 'الجبر',
          topicNameEn: 'Algebra',
          selectedOptionIndex: 1,
          textAnswer: null,
          correctOptionIndex: 1,
          acceptedAnswers: [],
          modelAnswerText: 'Divide both sides by 2 to get x = 5.',
          model_answer_text: 'Divide both sides by 2 to get x = 5.',
          youtubeSolutionUrl: null,
          isCorrect: true,
          newlyMastered: true,
          status: 'MASTERED',
          attemptsCount: 1
        }
      ]
    };
    submitReq.flush({ success: true, data: mockRetakeRes });
    fixture.detectChanges();

    const reviewEl = fixture.nativeElement.querySelector('[data-testid="mistake-retake-review"]');
    expect(reviewEl).toBeTruthy();
    expect(reviewEl.textContent).toContain('Divide both sides by 2 to get x = 5.');

    // Exit runner triggers refresh of Mistake Bank
    const exitBtn = fixture.nativeElement.querySelector(
      '[data-testid="mistake-runner-exit-btn"]'
    ) as HTMLButtonElement;
    exitBtn.click();

    const refreshReq = httpMock.expectOne(
      (req) => req.url === '/api/v1/student/mistake-bank' && req.params.get('status') === 'ALL'
    );
    refreshReq.flush({ success: true, data: mockBankData });
    fixture.detectChanges();
    expect(component.activePracticeSession()).toBeNull();
  });
});
