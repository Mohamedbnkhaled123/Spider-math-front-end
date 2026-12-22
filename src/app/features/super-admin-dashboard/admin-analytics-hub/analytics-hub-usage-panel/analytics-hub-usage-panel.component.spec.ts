import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_USAGE_AND_FUNNEL } from '../../../../testing/component-spec-fixtures.util';
import { AnalyticsHubUsagePanelComponent } from './analytics-hub-usage-panel.component';

describe('AnalyticsHubUsagePanelComponent', () => {
  let fixture: ComponentFixture<AnalyticsHubUsagePanelComponent>;
  let component: AnalyticsHubUsagePanelComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsHubUsagePanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsHubUsagePanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('usageAndFunnel', MOCK_USAGE_AND_FUNNEL);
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
