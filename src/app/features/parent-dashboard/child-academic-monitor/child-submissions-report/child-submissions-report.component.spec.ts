import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ChildSubmissionsReportComponent } from './child-submissions-report.component';

describe('ChildSubmissionsReportComponent', () => {
  let fixture: ComponentFixture<ChildSubmissionsReportComponent>;
  let component: ChildSubmissionsReportComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChildSubmissionsReportComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChildSubmissionsReportComponent);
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

  it('should link review mistakes directly to shared parent feedback route instead of duplicate modal', () => {
    fixture.componentRef.setInput('submissions', [
      {
        submissionId: 'sub_parent_42',
        assessmentTitleAr: 'D.Q 3',
        assessmentTitleEn: 'D.Q 3',
        unitTitleAr: 'Dakaahlia Models',
        unitTitleEn: 'Dakaahlia Models',
        category: 'QUIZ',
        scorePercentage: 88,
        finalTotalScore: 14,
        maxScore: 16,
        gradedAt: '2026-12-22T10:00:00.000Z',
        mistakeCases: [{ questionOrder: 2, errorNote: 'راجع الإشارة' }]
      },
      {
        submissionId: 'sub_parent_43',
        assessmentTitleAr: 'D.Q 2',
        assessmentTitleEn: 'D.Q 2',
        unitTitleAr: 'Dakaahlia Models',
        unitTitleEn: 'Dakaahlia Models',
        category: 'QUIZ',
        scorePercentage: 100,
        finalTotalScore: 16,
        maxScore: 16,
        gradedAt: '2026-12-22T10:00:00.000Z',
        mistakeCases: []
      }
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const mistakeLink = el.querySelector('[data-testid="parent-review-mistakes-link"]') as HTMLAnchorElement | null;
    expect(mistakeLink).toBeTruthy();
    expect(mistakeLink?.getAttribute('href')).toContain('/parent/submissions/sub_parent_42/feedback');
    expect(mistakeLink?.getAttribute('href')).toContain('tab=mistakes');

    const answersLink = el.querySelector('[data-testid="parent-view-answers-link"]') as HTMLAnchorElement | null;
    expect(answersLink).toBeTruthy();
    expect(answersLink?.getAttribute('href')).toContain('/parent/submissions/sub_parent_43/feedback');
  });
});
