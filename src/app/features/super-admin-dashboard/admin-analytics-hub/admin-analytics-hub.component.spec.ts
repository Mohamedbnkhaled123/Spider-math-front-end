import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminAnalyticsHubComponent } from './admin-analytics-hub.component';
import { ANALYTICS_SELECTION_STORAGE_KEY } from './analytics-hub-categories.config';
import { IAdminAnalyticsHubResponse } from '../../../core/services/analytics.models';

function buildMockHubResponse(): IAdminAnalyticsHubResponse {
  return {
    topGroupMistakes: [
      {
        assessmentId: 'asm_1',
        assessmentTitleAr: 'امتحان التفاضل الأول',
        assessmentTitleEn: 'Calculus Exam 1',
        questionId: 'q_1',
        questionText: 'أوجد مشتقة الدالة عند النقطة الحرجة',
        topicKey: 'CALCULUS',
        topicNameAr: 'التفاضل والتكامل',
        topicNameEn: 'Calculus',
        attemptsCount: 25,
        wrongCount: 18,
        missRatePct: 72
      }
    ],
    contentTracker: {
      summary: {
        totalUnits: 6,
        totalLectures: 18,
        totalAssessments: 14,
        missingPdfCount: 1,
        missingQuizCount: 2,
        missingModelAnswersCount: 1
      },
      missingPdfLectures: [
        {
          lectureId: 'lec_1',
          titleAr: 'مراجعة النهايات',
          unitTitleAr: 'وحدة التفاضل',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3'
        }
      ],
      lecturesMissingQuiz: [
        {
          lectureId: 'lec_2',
          titleAr: 'تطبيقات الاشتقاق',
          unitTitleAr: 'وحدة التفاضل',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3'
        }
      ],
      assessmentsMissingModelAnswers: [
        {
          assessmentId: 'asm_2',
          titleAr: 'واجب التكامل المحدد',
          unitTitleAr: 'وحدة التكامل',
          missingQuestionsCount: 3,
          totalQuestionsCount: 10
        }
      ]
    },
    atRiskStudents: [
      {
        studentId: 'stu_1',
        fullName: 'أحمد سامي',
        studentHaCode: 'HA4102',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        reasonType: 'SCORE_DROP',
        scoreDropPct: 22,
        missedHomeworksCount: 0,
        recentAvgPct: 61
      }
    ],
    examIntegrity: [
      {
        submissionId: 'sub_1',
        studentId: 'stu_2',
        studentName: 'مريم طارق',
        studentHaCode: 'HA5220',
        assessmentId: 'asm_1',
        assessmentTitleAr: 'امتحان التفاضل الأول',
        tabSwitchCount: 4,
        isSuspiciousFastSolve: true,
        clockTamperDetected: false,
        elapsedTimeSec: 95,
        submittedAt: '2026-12-10T10:00:00.000Z'
      }
    ],
    usageAndFunnel: {
      curriculumBreakdown: {
        EGYPTIAN: 120,
        AMERICAN: 45,
        INTERNATIONAL: 30,
        GULF: 25,
        totalActiveStudents: 220
      },
      resourceEngagement: [
        {
          resourceType: 'LECTURE_PDF',
          resourceId: 'lec_10',
          titleSnapshot: 'ملخص قواعد الاشتقاق',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          viewsCount: 95,
          uniqueStudentsCount: 40,
          quizConversionCount: 32,
          conversionRatePct: 80
        }
      ],
      overallPdfToQuizRatePct: 76,
      conversionFunnel: {
        placementAttemptsCount: 400,
        registeredAccountsCount: 240,
        activeSubscriptionsCount: 160,
        placementToRegPct: 60,
        regToSubPct: 67
      },
      landingBounce: {
        days: 30,
        landingViews: 1000,
        landingEngagedClicks: 650,
        bounceDropOffPct: 35
      }
    },
    socialProofToggle: {
      showPublicSocialProof: true
    }
  };
}

describe('AdminAnalyticsHubComponent', () => {
  let component: AdminAnalyticsHubComponent;
  let fixture: ComponentFixture<AdminAnalyticsHubComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.removeItem(ANALYTICS_SELECTION_STORAGE_KEY);
    await TestBed.configureTestingModule({
      imports: [AdminAnalyticsHubComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAnalyticsHubComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('snapshot', {
      pendingDevicesCount: 2,
      pendingGradingCount: 3,
      registeredStudents: 34,
      newLeadsCount: 5
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const groupsReq = httpMock.expectOne('/api/v1/admin/live-groups');
    groupsReq.flush({ success: true, data: [{ id: 'grp_1', name: 'مجموعة التميز', curriculum: 'EGYPTIAN', gradeLevel: 'SEC_3', scheduleLabel: 'السبت', isActive: true, createdAt: '', membersCount: 10, activeMembersCount: 10, expiringSoonCount: 0, renewalDueCount: 0, members: [] }] });

    const hubReq = httpMock.expectOne('/api/v1/admin/analytics/hub?days=30');
    hubReq.flush({ success: true, data: buildMockHubResponse() });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should collapse filters by default, open on click, and render operations summary + all hub sections', () => {
    const el = fixture.nativeElement as HTMLElement;

    // Filters drawer starts collapsed for a clutter-free initial view
    expect(el.querySelector('[data-testid="hub-filters-drawer"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-filters-toggle"]')).toBeTruthy();

    // Operations summary (formerly top 4 cards) renders inside the hub and navigates on click
    const opsSummary = el.querySelector('[data-testid="hub-operations-summary"]');
    expect(opsSummary?.textContent).toContain('34');
    expect(opsSummary?.textContent).toContain('3');
    const emittedTabs: string[] = [];
    component.tabRequested.subscribe((t) => emittedTabs.push(t));
    (el.querySelector('[data-testid="ops-card-pending-grading"]') as HTMLButtonElement).click();
    expect(emittedTabs).toEqual(['grading']);

    // Open collapsible filters drawer
    (el.querySelector('[data-testid="hub-filters-toggle"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hub-filter-curriculum"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="hub-filter-grade"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="hub-filter-group"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="social-proof-toggle"]')).toBeTruthy();

    expect(el.querySelector('[data-testid="hub-top-mistakes"]')?.textContent).toContain('72%');
    expect(el.querySelector('[data-testid="hub-content-tracker"]')?.textContent).toContain('مراجعة النهايات');
    expect(el.querySelector('[data-testid="hub-at-risk-students"]')?.textContent).toContain('HA4102');
    expect(el.querySelector('[data-testid="hub-exam-integrity"]')?.textContent).toContain('HA5220');
    expect(el.querySelector('[data-testid="hub-curriculum-breakdown"]')?.textContent).toContain('220');
    expect(el.querySelector('[data-testid="hub-conversion-funnel"]')?.textContent).toContain('400');
    expect(el.querySelector('[data-testid="hub-landing-bounce"]')?.textContent).toContain('35%');
    expect(el.querySelector('[data-testid="hub-resource-engagement"]')?.textContent).toContain('95');
    expect(el.querySelector('[data-testid="resource-leak-alert-badge"]')).toBeNull();
  });

  it('should render tailored interactive charts for every analytics section', () => {
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="curriculum-donut-chart"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="conversion-funnel-chart"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="landing-bounce-gauge"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="content-completeness-chart"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="resource-comparison-chart"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="top-mistakes-severity-chart"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="at-risk-breakdown-bar"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="integrity-breakdown-bar"]')).toBeTruthy();
  });

  it('should strictly exclude any Excel export button or helper from the DOM', () => {
    const el = fixture.nativeElement as HTMLElement;
    const text = (el.textContent || '').toLowerCase();
    expect(text).not.toContain('excel');
    expect(text).not.toContain('xlsx');
    expect(text).not.toContain('csv');
    expect(text).not.toContain('إكسيل');

    const buttons = Array.from(el.querySelectorAll('button'));
    const hasExportBtn = buttons.some((btn) =>
      /excel|xlsx|csv|إكسيل/i.test(btn.textContent || '') ||
      /excel|export/i.test(btn.getAttribute('data-testid') || '')
    );
    expect(hasExportBtn).toBeFalse();
  });

  it('should toggle public social proof via PATCH and emit socialProofToggled', () => {
    const emitted: boolean[] = [];
    component.socialProofToggled.subscribe((val) => emitted.push(val));

    (fixture.nativeElement.querySelector('[data-testid="hub-filters-toggle"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const toggleBtn = fixture.nativeElement.querySelector('[data-testid="social-proof-toggle"]') as HTMLButtonElement;
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');

    toggleBtn.click();

    const patchReq = httpMock.expectOne('/api/v1/admin/analytics/social-proof-toggle');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ showPublicSocialProof: false });
    patchReq.flush({ success: true, data: { showPublicSocialProof: false } });

    fixture.detectChanges();
    expect(emitted).toEqual([false]);
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');
  });

  it('should reload hub with curriculum, grade, and days filters', () => {
    component.onCurriculumChange('EGYPTIAN');
    const req1 = httpMock.expectOne('/api/v1/admin/analytics/hub?curriculum=EGYPTIAN&days=30');
    expect(req1.request.method).toBe('GET');
    req1.flush({ success: true, data: buildMockHubResponse() });
    expect(component.selectedCurriculum()).toBe('EGYPTIAN');

    component.onDaysChange(7);
    const req2 = httpMock.expectOne('/api/v1/admin/analytics/hub?curriculum=EGYPTIAN&days=7');
    expect(req2.request.method).toBe('GET');
    req2.flush({ success: true, data: buildMockHubResponse() });
    expect(component.selectedDays()).toBe(7);
  });

  it('should filter analytics sections by category toggle and multi-select checkboxes with empty recovery', () => {
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-testid="hub-filters-toggle"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="analytics-category-selector"]')).toBeTruthy();

    // Deselect entire GROWTH category (3 widgets) -> hides curriculum, funnel, bounce
    const growthBtn = el.querySelector('[data-testid="analytics-cat-GROWTH"]') as HTMLButtonElement;
    growthBtn.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hub-curriculum-breakdown"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-conversion-funnel"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-landing-bounce"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-top-mistakes"]')).toBeTruthy();

    // Multi-select a single widget back inside GROWTH (CONVERSION_FUNNEL) alongside ACADEMIC
    const funnelToggle = el.querySelector('[data-testid="analytics-widget-toggle-CONVERSION_FUNNEL"]') as HTMLButtonElement;
    funnelToggle.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hub-conversion-funnel"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="hub-curriculum-breakdown"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-top-mistakes"]')).toBeTruthy();

    // Clear all -> shows empty state with restore button
    const clearBtn = el.querySelector('[data-testid="analytics-clear-selection"]') as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hub-empty-selection"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="hub-top-mistakes"]')).toBeNull();

    // Restore all -> brings every section back
    const restoreBtn = el.querySelector('[data-testid="hub-restore-all-btn"]') as HTMLButtonElement;
    restoreBtn.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hub-empty-selection"]')).toBeNull();
    expect(el.querySelector('[data-testid="hub-curriculum-breakdown"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="hub-top-mistakes"]')).toBeTruthy();
  });
});
