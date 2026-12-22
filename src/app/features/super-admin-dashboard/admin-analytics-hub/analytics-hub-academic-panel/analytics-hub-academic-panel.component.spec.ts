import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_CONTENT_TRACKER } from '../../../../testing/component-spec-fixtures.util';
import { AnalyticsHubAcademicPanelComponent } from './analytics-hub-academic-panel.component';

describe('AnalyticsHubAcademicPanelComponent', () => {
  let fixture: ComponentFixture<AnalyticsHubAcademicPanelComponent>;
  let component: AnalyticsHubAcademicPanelComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsHubAcademicPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsHubAcademicPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('topGroupMistakes', []);
    fixture.componentRef.setInput('contentTracker', MOCK_CONTENT_TRACKER);
    fixture.componentRef.setInput('atRiskStudents', []);
    fixture.componentRef.setInput('examIntegrity', []);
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
