import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AnalyticsDonutChartComponent } from './analytics-donut-chart.component';

describe('AnalyticsDonutChartComponent', () => {
  let fixture: ComponentFixture<AnalyticsDonutChartComponent>;
  let component: AnalyticsDonutChartComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsDonutChartComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsDonutChartComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('slices', []);
    fixture.componentRef.setInput('total', 0);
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
