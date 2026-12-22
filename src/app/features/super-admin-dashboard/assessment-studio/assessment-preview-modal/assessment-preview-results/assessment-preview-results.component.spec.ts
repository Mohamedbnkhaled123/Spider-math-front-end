import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_PREVIEW_SCORING_SUMMARY } from '../../../../../testing/component-spec-fixtures.util';
import { AssessmentPreviewResultsComponent } from './assessment-preview-results.component';

describe('AssessmentPreviewResultsComponent', () => {
  let fixture: ComponentFixture<AssessmentPreviewResultsComponent>;
  let component: AssessmentPreviewResultsComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentPreviewResultsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentPreviewResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('questions', []);
    fixture.componentRef.setInput('scoringSummary', MOCK_PREVIEW_SCORING_SUMMARY);
    fixture.componentRef.setInput('selectedMcqAnswers', {});
    fixture.componentRef.setInput('textAnswers', {});
    fixture.componentRef.setInput('essayAnswers', {});
    fixture.componentRef.setInput('essayPhotoAttached', {});
    fixture.componentRef.setInput('isCelebrationEligible', true);
    fixture.componentRef.setInput('encouragingPhrase', 'أحسنت!');
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });
});
