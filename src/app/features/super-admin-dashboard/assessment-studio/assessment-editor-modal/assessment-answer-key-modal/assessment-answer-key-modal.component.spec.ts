import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { IAdminAssessmentQuestion } from '@core/models';
import { AssessmentAnswerKeyModalComponent } from './assessment-answer-key-modal.component';

describe('AssessmentAnswerKeyModalComponent', () => {
  let fixture: ComponentFixture<AssessmentAnswerKeyModalComponent>;
  let component: AssessmentAnswerKeyModalComponent;
  let httpMock: HttpTestingController;

  const sampleQuestions: IAdminAssessmentQuestion[] = [
    {
      id: 'q_1',
      order: 1,
      type: 'MCQ',
      textAr: 'مجموع قياسات زوايا المثلث يساوي:',
      options: ['90°', '180°', '270°', '360°'],
      correctOptionIndex: 0,
      points: 1
    },
    {
      id: 'q_2',
      order: 2,
      type: 'INPUT_TEXT',
      textAr: 'أوجد قيمة x إذا كان 2x = 10',
      options: [],
      correctOptionIndex: 0,
      acceptedAnswers: [],
      points: 2
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentAnswerKeyModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentAnswerKeyModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('questions', sampleQuestions);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and match answer key onto existing saved questions then emit applied updates', async () => {
    component.isOpen.set(true);
    component.fileName.set('answers.webp');
    component.mimeType.set('image/webp');
    component.base64Data.set('data:image/webp;base64,dGVzdGtleQ==');
    fixture.detectChanges();

    const appliedSpy = spyOn(component.answersApplied, 'emit');
    const matchPromise = component.runAnswerKeyMatch();

    const req = httpMock.expectOne('/api/v1/admin/assessments/ai-match-answer-key');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.questions.length).toBe(2);
    req.flush({
      success: true,
      data: {
        matchedCount: 2,
        totalCount: 2,
        matches: [
          {
            questionId: 'q_1',
            order: 1,
            matched: true,
            correct_option_index: 1,
            model_answer_text: 'مجموع زوايا المثلث 180 درجة'
          },
          {
            questionId: 'q_2',
            order: 2,
            matched: true,
            accepted_answers: ['5'],
            model_answer_text: 'x = 10 / 2 = 5'
          }
        ]
      }
    });

    await matchPromise;
    fixture.detectChanges();

    expect(component.matchedCount()).toBe(2);
    expect(component.checkedCount()).toBe(2);

    const applyBtn = fixture.nativeElement.querySelector(
      '[data-testid="apply-matched-answers-btn"]'
    ) as HTMLButtonElement;
    expect(applyBtn).toBeTruthy();
    applyBtn.click();

    expect(appliedSpy).toHaveBeenCalledWith([
      {
        questionId: 'q_1',
        correctOptionIndex: 1,
        explanationAr: 'مجموع زوايا المثلث 180 درجة'
      },
      {
        questionId: 'q_2',
        acceptedAnswers: ['5'],
        explanationAr: 'x = 10 / 2 = 5'
      }
    ]);
    expect(component.isOpen()).toBeFalse();
  });

  it('should split a 44-question Digital SAT multi-module exam into 4 module-pure batches with restarted 1..22 numbering and merge all results', async () => {
    const satQuestions: IAdminAssessmentQuestion[] = Array.from({ length: 44 }, (_, idx) => {
      const mod: 1 | 2 = idx < 22 ? 1 : 2;
      const modQ = idx < 22 ? idx + 1 : idx - 21;
      return {
        id: `sat_m${mod}_q${modQ}`,
        order: idx + 1,
        moduleIndex: mod,
        type: 'MCQ',
        textAr: `SAT Module ${mod} Question ${modQ}`,
        options: ['1', '2', '3', '4'],
        correctOptionIndex: 0,
        points: 1
      };
    });

    fixture.componentRef.setInput('questions', satQuestions);
    component.isOpen.set(true);
    component.fileName.set('sat-answers.pdf');
    component.mimeType.set('application/pdf');
    component.base64Data.set('data:application/pdf;base64,JVBERi0xLjQK');
    fixture.detectChanges();

    expect(component.hasMultiModule()).toBeTrue();
    expect(component.module1Count()).toBe(22);
    expect(component.module2Count()).toBe(22);

    const matchPromise = component.runAnswerKeyMatch();

    const expectedBatches = [
      { mod: 1, startOrder: 1, startModQ: 1, count: 11 },
      { mod: 1, startOrder: 12, startModQ: 12, count: 11 },
      { mod: 2, startOrder: 23, startModQ: 1, count: 11 },
      { mod: 2, startOrder: 34, startModQ: 12, count: 11 }
    ];

    for (const batchSpec of expectedBatches) {
      await Promise.resolve();
      const req = httpMock.expectOne('/api/v1/admin/assessments/ai-match-answer-key');
      const sentQuestions = req.request.body.questions as Array<{
        questionId: string;
        order: number;
        moduleIndex?: number;
        moduleQuestionNumber?: number;
      }>;
      expect(sentQuestions.length).toBe(batchSpec.count);
      expect(sentQuestions[0].order).toBe(batchSpec.startOrder);
      expect(sentQuestions[0].moduleIndex).toBe(batchSpec.mod);
      expect(sentQuestions[0].moduleQuestionNumber).toBe(batchSpec.startModQ);
      expect(sentQuestions.every((q) => q.moduleIndex === batchSpec.mod)).toBeTrue();

      req.flush({
        success: true,
        data: {
          matchedCount: sentQuestions.length,
          totalCount: sentQuestions.length,
          matches: sentQuestions.map((q) => ({
            questionId: q.questionId,
            order: q.order,
            matched: true,
            correct_option_index: q.moduleIndex === 2 ? 2 : 1,
            model_answer_text: `Worked solution for M${q.moduleIndex} Q${q.moduleQuestionNumber}`
          }))
        }
      });
    }

    await matchPromise;
    fixture.detectChanges();

    expect(component.reviewItems().length).toBe(44);
    expect(component.matchedCount()).toBe(44);
    expect(component.checkedCount()).toBe(44);

    // Verify Module 1 Q1 and Module 2 Q1 kept distinct answers & module badges
    const m1q1 = component.reviewItems().find((i) => i.questionId === 'sat_m1_q1');
    const m2q1 = component.reviewItems().find((i) => i.questionId === 'sat_m2_q1');
    expect(m1q1?.correctOptionIndex).toBe(1);
    expect(m1q1?.moduleIndex).toBe(1);
    expect(m1q1?.moduleQuestionNumber).toBe(1);
    expect(m2q1?.correctOptionIndex).toBe(2);
    expect(m2q1?.moduleIndex).toBe(2);
    expect(m2q1?.moduleQuestionNumber).toBe(1);
  });
});
