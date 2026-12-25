import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { AiExtractionUploadStepComponent } from './ai-extraction-upload-step.component';

describe('AiExtractionUploadStepComponent', () => {
  let fixture: ComponentFixture<AiExtractionUploadStepComponent>;
  let component: AiExtractionUploadStepComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiExtractionUploadStepComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), AiExtractionWizardStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiExtractionUploadStepComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
    component.extractionApi.toggleCombinedQuestionsAndAnswers(false);
    component.extractionApi.clearAnswerKey();
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should default auto step-by-step solving to ON when no answer key is uploaded', () => {
    fixture.detectChanges();
    expect(component.extractionApi.includeStepByStepSolutions()).toBeTrue();
    const solveRadio = fixture.nativeElement.querySelector(
      '[data-testid="radio-solve-without-key"]'
    ) as HTMLInputElement;
    expect(solveRadio).toBeTruthy();
    expect(solveRadio.checked).toBeTrue();
  });

  it('should hide the answer key dropzone when combined Q&A file toggle is enabled', () => {
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="answer-key-dropzone"]')).toBeTruthy();

    const toggleBtn = el.querySelector('[data-testid="toggle-combined-qa-btn"]') as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();

    toggleBtn.click();
    fixture.detectChanges();

    expect(component.extractionApi.isCombinedQuestionsAndAnswers()).toBeTrue();
    expect(el.querySelector('[data-testid="answer-key-dropzone"]')).toBeNull();

    toggleBtn.click();
    fixture.detectChanges();

    expect(component.extractionApi.isCombinedQuestionsAndAnswers()).toBeFalse();
    expect(el.querySelector('[data-testid="answer-key-dropzone"]')).toBeTruthy();
  });
});
