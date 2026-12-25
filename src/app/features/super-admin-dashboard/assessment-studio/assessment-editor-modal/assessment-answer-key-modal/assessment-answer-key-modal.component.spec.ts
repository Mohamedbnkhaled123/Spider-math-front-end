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
});
