import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { FeedbackQuestionReviewListComponent } from './feedback-question-review-list.component';

describe('FeedbackQuestionReviewListComponent', () => {
  let fixture: ComponentFixture<FeedbackQuestionReviewListComponent>;
  let component: FeedbackQuestionReviewListComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeedbackQuestionReviewListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FeedbackQuestionReviewListComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should display teacher note prominently on wrong questions in MISTAKES_ONLY tab', () => {
    fixture.componentRef.setInput('activeReviewTab', 'MISTAKES_ONLY');
    fixture.componentRef.setInput('customMistakeCases', [
      {
        questionId: 'q-1',
        questionOrder: 1,
        questionPromptText: 'أوجد قيمة س',
        studentTextAnswer: '3',
        correctAnswerText: '5',
        teacherNote: 'انتبه لعكس الإشارة عند النقل للطرف الآخر',
        errorNote: 'انتبه لعكس الإشارة عند النقل للطرف الآخر',
        youtubeSolutionUrl: null
      }
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const noteBox = el.querySelector('[data-testid="mistake-teacher-note-display"]');
    expect(noteBox).toBeTruthy();
    expect(noteBox?.textContent).toContain('انتبه لعكس الإشارة عند النقل للطرف الآخر');
  });
});
