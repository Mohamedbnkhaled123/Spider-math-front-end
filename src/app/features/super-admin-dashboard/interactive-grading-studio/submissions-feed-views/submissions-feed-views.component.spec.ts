import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SubmissionsFeedViewsComponent } from './submissions-feed-views.component';

describe('SubmissionsFeedViewsComponent', () => {
  let fixture: ComponentFixture<SubmissionsFeedViewsComponent>;
  let component: SubmissionsFeedViewsComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmissionsFeedViewsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SubmissionsFeedViewsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('activeStudioTab', 'SUBMISSIONS');
    fixture.componentRef.setInput('viewGroupingMode', 'BY_STUDENT');
    fixture.componentRef.setInput('studentGroups', []);
    fixture.componentRef.setInput('paginatedSubmissions', []);
    fixture.componentRef.setInput('filteredPendingSubmissions', []);
    fixture.componentRef.setInput('expandedStudentKeys', new Set<string>());
    fixture.componentRef.setInput('selectedSubmissionIds', new Set<string>());
    fixture.componentRef.setInput('studentQuizSummaryMap', new Map());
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
