import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_CONSISTENCY } from '../../../../testing/component-spec-fixtures.util';
import { AnalyticsTrendChartComponent } from './analytics-trend-chart.component';

describe('AnalyticsTrendChartComponent', () => {
  let fixture: ComponentFixture<AnalyticsTrendChartComponent>;
  let component: AnalyticsTrendChartComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsTrendChartComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsTrendChartComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('consistency', MOCK_CONSISTENCY);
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
