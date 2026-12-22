import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ANALYTICS_SNAPSHOT } from '../../../../../testing/component-spec-fixtures.util';
import { AnalyticsOperationsSummaryComponent } from './analytics-operations-summary.component';

describe('AnalyticsOperationsSummaryComponent', () => {
  let fixture: ComponentFixture<AnalyticsOperationsSummaryComponent>;
  let component: AnalyticsOperationsSummaryComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsOperationsSummaryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsOperationsSummaryComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('snapshot', MOCK_ANALYTICS_SNAPSHOT);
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
