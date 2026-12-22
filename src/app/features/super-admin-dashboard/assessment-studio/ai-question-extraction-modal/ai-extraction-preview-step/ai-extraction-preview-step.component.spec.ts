import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { AiExtractionPreviewStepComponent } from './ai-extraction-preview-step.component';

describe('AiExtractionPreviewStepComponent', () => {
  let fixture: ComponentFixture<AiExtractionPreviewStepComponent>;
  let component: AiExtractionPreviewStepComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiExtractionPreviewStepComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), AiExtractionWizardStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiExtractionPreviewStepComponent);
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
});
