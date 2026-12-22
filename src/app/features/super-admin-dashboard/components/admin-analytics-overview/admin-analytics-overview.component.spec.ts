import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ANALYTICS_SNAPSHOT } from '../../../../testing/component-spec-fixtures.util';
import { AdminAnalyticsOverviewComponent } from './admin-analytics-overview.component';

describe('AdminAnalyticsOverviewComponent', () => {
  let fixture: ComponentFixture<AdminAnalyticsOverviewComponent>;
  let component: AdminAnalyticsOverviewComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAnalyticsOverviewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminAnalyticsOverviewComponent);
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
