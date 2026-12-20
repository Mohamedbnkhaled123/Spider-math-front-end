import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentAnalyticsPageComponent } from './student-analytics-page.component';
import { IStudentAnalyticsReport } from '../../../core/services/analytics.models';

function buildFullStudentAnalyticsReport(): IStudentAnalyticsReport {
  return {
    nextDue: {
      count: 1,
      items: [
        {
          assessmentId: 'asm_due_1',
          titleAr: 'واجب التفاضل الأسبوعي',
          titleEn: 'Weekly Calculus Homework',
          assessmentType: 'HOMEWORK',
          unitTitleAr: 'وحدة الاشتقاق',
          unitTitleEn: 'Derivatives Unit',
          availableUntil: '2026-12-28T20:00:00.000Z',
          isInProgress: false,
          lectureId: 'lec_1'
        }
      ]
    },
    scoreOverview: {
      currentAvgPct: 88,
      previous30dAvgPct: 80,
      trendDeltaPct: 8,
      trendDirection: 'UP',
      gradedCount: 5,
      currentPeriodCount: 3
    },
    topicMastery: [
      {
        topicKey: 'CALCULUS',
        nameAr: 'التفاضل والتكامل',
        nameEn: 'Calculus',
        earnedPoints: 42,
        totalPoints: 50,
        masteryPct: 84,
        questionsCount: 10,
        avgTimeSec: 45
      }
    ],
    timePerQuestion: {
      overallAvgSec: 48,
      totalTrackedQuestions: 15,
      slowestTopics: [],
      slowestQuestions: []
    },
    consistency: {
      stdDevPct: 6,
      stabilityScore: 94,
      status: 'STABLE',
      labelAr: 'أداء متزن ومستقر عبر الاختبارات الأخيرة',
      labelEn: 'Steady performance across recent assessments',
      recentSeries: [
        {
          assessmentId: 'asm_1',
          titleAr: 'اختبار 1',
          titleEn: 'Quiz 1',
          percentage: 85,
          submittedAt: '2026-12-01T10:00:00.000Z'
        },
        {
          assessmentId: 'asm_2',
          titleAr: 'اختبار 2',
          titleEn: 'Quiz 2',
          percentage: 91,
          submittedAt: '2026-12-08T10:00:00.000Z'
        }
      ]
    },
    questionTypeSplit: {
      mcqAccuracyPct: 90,
      mcqCount: 12,
      writtenAccuracyPct: 82,
      writtenCount: 5,
      inputTextAccuracyPct: 85,
      inputTextCount: 3,
      essayAccuracyPct: 80,
      essayCount: 2
    },
    mistakeBankProgress: {
      totalMistakes: 10,
      activeMistakes: 3,
      masteredMistakes: 7,
      recoveryPct: 70,
      attempt1AccuracyPct: 55,
      retakeMasteryPct: 85,
      improvementPct: 30
    },
    smartNextStep: {
      hasRecommendation: true,
      weakestTopicKey: 'CALCULUS',
      weakestTopicNameAr: 'التفاضل والتكامل',
      weakestTopicNameEn: 'Calculus',
      masteryPct: 62,
      activeMistakesInTopic: 3,
      actionRoute: '/student/mistake-bank',
      actionQueryParams: { topicKey: 'CALCULUS' },
      summaryAr: 'ركز على أخطاء التفاضل والتكامل لرفع نسبة الإتقان',
      summaryEn: 'Review active Calculus mistakes to boost mastery'
    },
    dailyMessage: {
      ar: 'الرياضيات تُفهم بالمنطق والتدرج',
      en: 'Mathematics rewards steady reasoning',
      dayIndex: 0,
      totalMessages: 15
    }
  };
}

function buildDelayedLockedReport(): IStudentAnalyticsReport {
  return {
    nextDue: { count: 0, items: [] },
    scoreOverview: {
      currentAvgPct: null,
      previous30dAvgPct: null,
      trendDeltaPct: null,
      trendDirection: 'FLAT',
      gradedCount: 0,
      currentPeriodCount: 0
    },
    topicMastery: [],
    timePerQuestion: {
      overallAvgSec: null,
      totalTrackedQuestions: 0,
      slowestTopics: [],
      slowestQuestions: []
    },
    consistency: {
      stdDevPct: null,
      stabilityScore: null,
      status: 'INSUFFICIENT_DATA',
      labelAr: 'تظهر المؤشرات فور إتاحة نتائج الاختبارات المعتمدة',
      labelEn: 'Metrics unlock once graded results are revealed',
      recentSeries: []
    },
    questionTypeSplit: {
      mcqAccuracyPct: null,
      mcqCount: 0,
      writtenAccuracyPct: null,
      writtenCount: 0,
      inputTextAccuracyPct: null,
      inputTextCount: 0,
      essayAccuracyPct: null,
      essayCount: 0
    },
    mistakeBankProgress: {
      totalMistakes: 0,
      activeMistakes: 0,
      masteredMistakes: 0,
      recoveryPct: 0,
      attempt1AccuracyPct: 0,
      retakeMasteryPct: 0,
      improvementPct: 0
    },
    smartNextStep: {
      hasRecommendation: false,
      weakestTopicKey: null,
      weakestTopicNameAr: null,
      weakestTopicNameEn: null,
      masteryPct: null,
      activeMistakesInTopic: 0,
      actionRoute: '/student/mistake-bank',
      actionQueryParams: {},
      summaryAr: 'لا توجد أخطاء نشطة للمراجعة حالياً',
      summaryEn: 'No active mistakes awaiting review right now'
    },
    dailyMessage: {
      ar: 'الرياضيات تُفهم بالمنطق والتدرج',
      en: 'Mathematics rewards steady reasoning',
      dayIndex: 0,
      totalMessages: 15
    }
  };
}

describe('StudentAnalyticsPageComponent', () => {
  let fixture: ComponentFixture<StudentAnalyticsPageComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentAnalyticsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(StudentAnalyticsPageComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should render student analytics sections and Smart Next Step link with topicKey query param', () => {
    const req = httpMock.expectOne('/api/v1/student/analytics');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: buildFullStudentAnalyticsReport() });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="student-analytics-page"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="student-analytics-view"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="analytics-kpi-grid"]')?.textContent).toContain('88%');
    expect(el.querySelector('[data-testid="analytics-trend-chart-card"] svg[role="img"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="analytics-next-due-card"]')?.textContent).toContain('واجب التفاضل الأسبوعي');

    const ctaLink = el.querySelector('[data-testid="analytics-smart-next-step-cta"]') as HTMLAnchorElement | null;
    expect(ctaLink).toBeTruthy();
    const href = ctaLink?.getAttribute('href') || '';
    expect(href).toContain('/student/mistake-bank');
    expect(href).toContain('topicKey=CALCULUS');
  });

  it('should render delayed-reveal empty/locked state cleanly without Smart Next Step CTA', () => {
    const req = httpMock.expectOne('/api/v1/student/analytics');
    req.flush({ success: true, data: buildDelayedLockedReport() });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="analytics-kpi-grid"]')?.textContent).toContain('—');
    expect(el.querySelector('[data-testid="analytics-trend-chart-card"] svg[role="img"]')).toBeFalsy();
    expect(el.querySelector('[data-testid="analytics-smart-next-step-cta"]')).toBeFalsy();
    expect(el.textContent).not.toContain('NaN');
  });
});
