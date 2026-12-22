import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_QUESTION_TYPE_SPLIT, MOCK_TIME_PER_QUESTION } from '../../../../testing/component-spec-fixtures.util';
import { AnalyticsTopicBreakdownComponent } from './analytics-topic-breakdown.component';

describe('AnalyticsTopicBreakdownComponent', () => {
  let fixture: ComponentFixture<AnalyticsTopicBreakdownComponent>;
  let component: AnalyticsTopicBreakdownComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsTopicBreakdownComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsTopicBreakdownComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('topicMastery', []);
    fixture.componentRef.setInput('questionTypeSplit', MOCK_QUESTION_TYPE_SPLIT);
    fixture.componentRef.setInput('timePerQuestion', MOCK_TIME_PER_QUESTION);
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
