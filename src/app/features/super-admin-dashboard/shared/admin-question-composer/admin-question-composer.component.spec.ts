import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_QUESTION_COMPOSER_DRAFT } from '../../../../testing/component-spec-fixtures.util';
import { AdminQuestionComposerComponent } from './admin-question-composer.component';

describe('AdminQuestionComposerComponent', () => {
  let fixture: ComponentFixture<AdminQuestionComposerComponent>;
  let component: AdminQuestionComposerComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminQuestionComposerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminQuestionComposerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('draft', MOCK_QUESTION_COMPOSER_DRAFT);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should enable the AI step-by-step solution button when a question image is attached even if text is empty', () => {
    fixture.componentRef.setInput('draft', {
      ...MOCK_QUESTION_COMPOSER_DRAFT,
      textAr: '',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/geo.webp'
    });
    fixture.detectChanges();

    const btn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '[data-testid="generate-ai-solution-btn"]'
    );
    expect(btn).toBeTruthy();
    expect(btn!.disabled).toBeFalse();
  });
});
