import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ASSESSMENT_ITEM } from '../../../../../testing/component-spec-fixtures.util';
import { AssessmentEditorStore } from '../../services/assessment-editor.store';
import { AssessmentQuestionsListComponent } from './assessment-questions-list.component';

describe('AssessmentQuestionsListComponent', () => {
  let fixture: ComponentFixture<AssessmentQuestionsListComponent>;
  let component: AssessmentQuestionsListComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentQuestionsListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), AssessmentEditorStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentQuestionsListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('assessment', MOCK_ASSESSMENT_ITEM);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should NOT render the green accepted-answers box for INPUT_TEXT questions and should show model answer cleanly', () => {
    fixture.componentRef.setInput('assessment', {
      ...MOCK_ASSESSMENT_ITEM,
      questions: [
        {
          id: 'q-text-1',
          order: 1,
          type: 'INPUT_TEXT',
          textAr: 'معادلة المستقيم الذي ميله $3$ هي $dots\\dots\\dots\\$',
          options: [],
          correctOptionIndex: 0,
          acceptedAnswers: ['y = 3x - 4'],
          points: 2,
          explanationAr: 'صورة معادلة الخط المستقيم هي $y = mx + c.\\n$ الميل $m = 3$'
        }
      ]
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement.textContent || '') as string;
    expect(text).not.toContain('الإجابات المقبولة للتصحيح التلقائي');
    expect(text).not.toContain('Accepted Auto-Graded Answers');
    expect(text).not.toContain('\\n');
    expect(text).not.toContain('dots\\dots');
    expect(fixture.nativeElement.querySelectorAll('.katex-error').length).toBe(0);
  });
});
