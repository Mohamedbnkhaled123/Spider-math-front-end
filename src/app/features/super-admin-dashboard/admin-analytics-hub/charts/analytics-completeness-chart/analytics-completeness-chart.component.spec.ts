import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AnalyticsCompletenessChartComponent } from './analytics-completeness-chart.component';

describe('AnalyticsCompletenessChartComponent', () => {
  let fixture: ComponentFixture<AnalyticsCompletenessChartComponent>;
  let component: AnalyticsCompletenessChartComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsCompletenessChartComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsCompletenessChartComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('pillars', []);
    fixture.componentRef.setInput('activeKey', 'MISSING_PDF');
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
