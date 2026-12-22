import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QuestionReviewCardComponent, IQuestionReviewCardItem } from './question-review-card.component';

describe('QuestionReviewCardComponent', () => {
  let fixture: ComponentFixture<QuestionReviewCardComponent>;
  let component: QuestionReviewCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuestionReviewCardComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(QuestionReviewCardComponent);
    component = fixture.componentInstance;
  });

  it('auto-expands step-by-step model answer in TEACHER mode even for correct questions', () => {
    const item: IQuestionReviewCardItem = {
      questionId: 'q-1',
      questionOrder: 1,
      questionType: 'MCQ',
      questionText: '2 + 3 = ?',
      points: 2,
      pointsEarned: 2,
      isCorrect: true,
      options: ['4', '5'],
      selectedOptionIndex: 1,
      correctOptionIndex: 1,
      modelAnswerText: 'نجمع 2 + 3 فيكون الناتج 5'
    };

    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('mode', 'TEACHER');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const modelBox = el.querySelector('[data-testid="question-model-answer-box"]');
    expect(modelBox).toBeTruthy();
    expect(modelBox?.textContent).toContain('نجمع 2 + 3 فيكون الناتج 5');
  });

  it('keeps model answer collapsible on correct questions in STUDENT mode and auto-expanded on wrong questions', () => {
    const correctItem: IQuestionReviewCardItem = {
      questionId: 'q-2',
      questionOrder: 2,
      questionType: 'MCQ',
      questionText: '3 × 4 = ?',
      points: 2,
      pointsEarned: 2,
      isCorrect: true,
      options: ['12', '10'],
      selectedOptionIndex: 0,
      correctOptionIndex: 0,
      modelAnswerText: 'حاصل ضرب 3 في 4 يساوي 12'
    };

    fixture.componentRef.setInput('item', correctItem);
    fixture.componentRef.setInput('mode', 'STUDENT');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('حاصل ضرب 3 في 4 يساوي 12');
    const toggleBtn = el.querySelector('[data-testid="toggle-model-answer-btn"]') as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();
    toggleBtn.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('حاصل ضرب 3 في 4 يساوي 12');
  });

  it('renders side-by-side essay photos alongside model answer for both teacher and student', () => {
    const essayItem: IQuestionReviewCardItem = {
      questionId: 'q-essay',
      questionOrder: 3,
      questionType: 'ESSAY_PHOTO',
      questionText: 'برهن أن المثلث متساوي الساقين',
      points: 5,
      pointsEarned: 3,
      isPendingManualGrading: false,
      gradingDecision: 'HALF',
      studentSolutionImages: [{ imageUrl: 'https://cdn.example.com/solution.webp', rotationDeg: 0 }],
      modelAnswerText: 'الخطوة 1: نثبت تساوي الزاويتين'
    };

    fixture.componentRef.setInput('item', essayItem);
    fixture.componentRef.setInput('mode', 'TEACHER');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="essay-side-by-side-review"]')).toBeTruthy();
    expect(el.textContent).toContain('الخطوة 1: نثبت تساوي الزاويتين');
  });
});
