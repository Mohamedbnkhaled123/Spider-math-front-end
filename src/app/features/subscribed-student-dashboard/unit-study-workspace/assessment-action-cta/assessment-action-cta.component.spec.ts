import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AssessmentActionCtaComponent } from './assessment-action-cta.component';

describe('AssessmentActionCtaComponent', () => {
  let fixture: ComponentFixture<AssessmentActionCtaComponent>;
  let component: AssessmentActionCtaComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentActionCtaComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentActionCtaComponent);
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

  it('enforces UPCOMING and EXPIRED inline pills when respectTimeWindow is true and unlocks cleanly on OPEN', () => {
    const baseAsm = {
      _id: 'asm_sched_1',
      titleAr: 'كويز مجدول',
      titleEn: 'Scheduled Quiz',
      assessmentType: 'QUIZ' as const,
      timeLimitMinutes: 20,
      totalPoints: 10,
      questionsCount: 5,
      maxAttempts: 1,
      availableFrom: '2026-12-29T16:00:00.000Z',
      availableUntil: '2026-12-29T18:00:00.000Z',
      studentAttemptStatus: {
        completedAttemptsCount: 0,
        inProgressSubmissionId: null,
        latestSubmissionId: null,
        resultVisibility: null,
        finalTotalScore: null,
        timeWindowState: 'UPCOMING' as const
      }
    };

    fixture.componentRef.setInput('assessment', baseAsm);
    fixture.componentRef.setInput('assessmentId', 'asm_sched_1');
    fixture.componentRef.setInput('variant', 'full');
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('respectTimeWindow', true);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[data-testid="assessment-cta-upcoming"]')).toBeTruthy();
    expect(host.querySelector('button')).toBeNull();

    // Window transitions to OPEN -> Start Exam button appears
    fixture.componentRef.setInput('assessment', {
      ...baseAsm,
      studentAttemptStatus: {
        ...baseAsm.studentAttemptStatus,
        timeWindowState: 'OPEN' as const
      }
    });
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="assessment-cta-upcoming"]')).toBeNull();
    expect(host.querySelector('button')).toBeTruthy();

    // Window transitions to EXPIRED -> Submission Closed pill appears
    fixture.componentRef.setInput('assessment', {
      ...baseAsm,
      studentAttemptStatus: {
        ...baseAsm.studentAttemptStatus,
        timeWindowState: 'EXPIRED' as const
      }
    });
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="assessment-cta-expired"]')).toBeTruthy();
    expect(host.querySelector('button')).toBeNull();
  });
});
