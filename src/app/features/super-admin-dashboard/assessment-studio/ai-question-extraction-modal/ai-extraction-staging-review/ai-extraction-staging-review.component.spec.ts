import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { AiExtractionStagingReviewComponent } from './ai-extraction-staging-review.component';

describe('AiExtractionStagingReviewComponent', () => {
  let fixture: ComponentFixture<AiExtractionStagingReviewComponent>;
  let component: AiExtractionStagingReviewComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiExtractionStagingReviewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), AiExtractionWizardStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiExtractionStagingReviewComponent);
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
