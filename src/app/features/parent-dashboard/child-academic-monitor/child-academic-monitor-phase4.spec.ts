import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PLATFORM_ID } from '@angular/core';
import { ChildAcademicMonitorComponent } from './child-academic-monitor.component';
import { ChildAcademicReport } from './child-academic-monitor.models';
import { buildParentPdfReportHtml, escapeHtml, printParentReport } from './parent-pdf-report.util';
import { buildParentReportShareText, shareParentReport } from './parent-report-share.util';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function buildMockReport(overrides: Partial<ChildAcademicReport> = {}): ChildAcademicReport {
  return {
    studentId: 'std_101',
    studentName: 'سلمى محمود حسن',
    haCode: 'HA2048',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    presence: {
      isOnline: false,
      activityTextAr: 'غير متصل حالياً',
      activityTextEn: 'Currently offline',
      lastActiveTextAr: 'آخر ظهور منذ ساعة',
      lastActiveTextEn: 'Last seen 1h ago',
      lastSeenAt: '2026-04-10T10:00:00.000Z'
    },
    overallWatchPercentage: 84,
    totalXp: 1240,
    liveAttendance: null,
    insights: {
      monthlySummary: {
        ar: 'تحسن ملحوظ في التفاضل بنسبة 12% خلال الشهر الحالي مع ثبات الالتزام بالواجبات.',
        en: 'Notable 12% improvement in Calculus this month with steady homework completion.',
        improvementPct: 12,
        strongestTopicAr: 'التفاضل',
        strongestTopicEn: 'Calculus',
        focusTopicAr: 'الهندسة الفراغية',
        focusTopicEn: 'Solid Geometry'
      },
      commitment: {
        isLiveMember: false,
        liveAttendancePct: null,
        onTimeHomeworkPct: 90,
        onTimeHomeworkCount: 9,
        totalHomeworkCount: 10,
        gradeRank: 5,
        gradeTotalStudents: 120,
        groupRank: null,
        groupTotalStudents: 0,
        avgExamPct: 87
      },
      progressAnalysis: {
        weeklyTrend: [
          { weekLabelAr: 'الأسبوع 1', weekLabelEn: 'Week 1', avgPct: 76, count: 2 },
          { weekLabelAr: 'الأسبوع 2', weekLabelEn: 'Week 2', avgPct: 82, count: 2 },
          { weekLabelAr: 'الأسبوع 3', weekLabelEn: 'Week 3', avgPct: 85, count: 3 },
          { weekLabelAr: 'الأسبوع 4', weekLabelEn: 'Week 4', avgPct: 91, count: 2 }
        ],
        mistakeRecoveryPct: 75,
        masteredMistakes: 9,
        activeMistakes: 3,
        consistencyStatus: 'STABLE',
        stdDevPct: 6.2,
        mcqAccuracyPct: 90,
        writtenAccuracyPct: 82
      },
      teacherMonthlyNote: {
        monthKey: '2026-04',
        noteText: 'أداء منظم ومستقر، يُنصح بمراجعة مسائل الهندسة الفراغية قبل الاختبار الشهري.',
        writtenByName: 'م/ هبة عبدالوهاب',
        updatedAt: '2026-04-12T12:00:00.000Z'
      }
    },
    units: [
      {
        unitId: 'u1',
        unitTitleAr: 'الوحدة الأولى: التفاضل',
        unitTitleEn: 'Unit 1: Calculus',
        watchPercentage: 84,
        completedLectures: 5,
        totalLectures: 6,
        subscriptionExpiresAt: '',
        isExpired: false
      }
    ],
    submissions: [
      {
        submissionId: 'sub_1',
        assessmentTitleAr: 'اختبار التفاضل الأسبوعي',
        assessmentTitleEn: 'Weekly Calculus Quiz',
        unitTitleAr: 'الوحدة الأولى: التفاضل',
        unitTitleEn: 'Unit 1: Calculus',
        category: 'QUIZ',
        scorePercentage: 91,
        finalTotalScore: 18,
        maxScore: 20,
        gradedAt: '2026-04-11T14:00:00.000Z',
        mistakeCases: []
      }
    ],
    ...overrides
  };
}

describe('ChildAcademicMonitor Phase 4 (Parent Insights, Print PDF & Share)', () => {
  let component: ChildAcademicMonitorComponent;
  let fixture: ComponentFixture<ChildAcademicMonitorComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChildAcademicMonitorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ChildAcademicMonitorComponent);
    component = fixture.componentInstance;
    component.langService.setLanguage('ar');
    fixture.componentRef.setInput('childId', 'std_101');
    fixture.detectChanges();

    const req = httpTesting.expectOne('/api/v1/parent/child/std_101/full-report');
    const initialMock = buildMockReport();
    req.flush({
      success: true,
      data: {
        student: {
          studentId: initialMock.studentId,
          studentCode: initialMock.haCode,
          fullName: initialMock.studentName,
          totalXp: initialMock.totalXp,
          curriculum: initialMock.curriculum,
          gradeLevel: initialMock.gradeLevel
        },
        presence: initialMock.presence,
        attendanceMetrics: { overallWatchPercentage: initialMock.overallWatchPercentage },
        liveAttendance: null,
        insights: initialMock.insights,
        units: initialMock.units,
        gradedAssessments: initialMock.submissions
      }
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should render monthly summary, commitment strip, 4-week SVG trend, mistake recovery & teacher note with clean Arabic copy', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-testid="parent-monthly-summary-text"]')?.textContent).toContain('تحسن ملحوظ في التفاضل');
    expect(el.querySelector('[data-testid="parent-monthly-improvement"] bdi[dir="ltr"]')?.textContent?.trim()).toBe('+12%');
    expect(el.querySelector('[data-testid="parent-mistake-recovery-pct"]')?.textContent?.trim()).toBe('75%');
    expect(el.querySelector('[data-testid="parent-mcq-accuracy"]')?.textContent?.trim()).toBe('90%');
    expect(el.querySelector('[data-testid="parent-written-accuracy"]')?.textContent?.trim()).toBe('82%');
    expect(el.querySelector('[data-testid="parent-teacher-note-text"]')?.textContent).toContain('أداء منظم ومستقر');

    const trendCard = el.querySelector('[data-testid="parent-weekly-trend-card"]');
    expect(trendCard?.querySelector('svg polyline')).toBeTruthy();
    expect(trendCard?.querySelectorAll('svg circle').length).toBe(4);

    // Zero emojis and zero technical jargon in Arabic copy
    const panelText = el.querySelector('[data-testid="parent-insights-panel"]')?.textContent || '';
    expect(EMOJI_PATTERN.test(panelText)).toBeFalse();
    expect(panelText).not.toMatch(/\b(PDF|Cloudinary|Base64|ObjectId|UUID|HTTPS)\b/i);
    expect(el.querySelector('[data-testid="parent-download-pdf-btn"]')?.textContent).toContain('تحميل تقرير ولي الأمر');
  });

  it('should hide live attendance metric in commitment strip when liveAttendance is null and show it when active live member', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="parent-commitment-live-attendance"]')).toBeNull();

    const base = component.report()!;
    component.report.set({
      ...base,
      liveAttendance: {
        isLiveMember: true,
        groups: [
          {
            groupId: 'g1',
            name: 'مجموعة 3 ثانوي',
            scheduleLabel: 'سبت وثلاثاء',
            subscriptionRenewalDate: '2026-06-25T00:00:00.000Z',
            renewalStatus: 'ACTIVE',
            daysRemaining: 20
          }
        ],
        totalSessions: 8,
        presentCount: 7,
        lateCount: 1,
        excusedCount: 0,
        absentCount: 0,
        attendancePercentage: 95,
        recentSessions: []
      },
      insights: {
        ...base.insights!,
        commitment: {
          ...base.insights!.commitment,
          isLiveMember: true,
          liveAttendancePct: 95,
          groupRank: 2,
          groupTotalStudents: 25
        }
      }
    });
    fixture.detectChanges();

    const liveMetric = el.querySelector('[data-testid="parent-commitment-live-attendance"]');
    expect(liveMetric).toBeTruthy();
    expect(liveMetric?.textContent).toContain('95%');
    expect(liveMetric?.textContent).toContain('2 / 25');
  });

  it('should escape XSS payloads, omit scripts & emojis, and honor A4 print rules in buildParentPdfReportHtml', () => {
    const xssReport = buildMockReport({
      studentName: '<script>alert("xss")</script>سلمى',
      insights: {
        ...buildMockReport().insights!,
        monthlySummary: {
          ...buildMockReport().insights!.monthlySummary,
          ar: '<img src=x onerror="alert(1)"> تحسن ممتاز'
        },
        teacherMonthlyNote: {
          monthKey: '2026-04',
          noteText: '<svg onload="evil()"> ملاحظة مهمة',
          writtenByName: '<b>م/ هبة</b>',
          updatedAt: null
        }
      }
    });

    const html = buildParentPdfReportHtml(xssReport, true);

    expect(html).toContain('@page { size: A4 portrait; margin: 12mm; }');
    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg onload=');
    expect(html).toContain(escapeHtml('<script>alert("xss")</script>سلمى'));
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('<svg viewBox="0 0 540 172"');
    expect(html).not.toContain('حضور البث المباشر');
    expect(EMOJI_PATTERN.test(html)).toBeFalse();
  });

  it('should print via hidden iframe and clean up on afterprint with 60s fallback timer', () => {
    jasmine.clock().install();
    try {
      const report = buildMockReport();
      const beforeIframes = document.querySelectorAll('iframe[aria-hidden="true"]').length;

      printParentReport(report, true);

      const iframes = Array.from(document.querySelectorAll('iframe[aria-hidden="true"]'));
      expect(iframes.length).toBe(beforeIframes + 1);
      const createdIframe = iframes[iframes.length - 1] as HTMLIFrameElement;
      const win = createdIframe.contentWindow!;
      const printSpy = spyOn(win, 'print');

      jasmine.clock().tick(200);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Should NOT be removed at 5 seconds (allows slow Save-as-PDF dialogs)
      jasmine.clock().tick(5_000);
      expect(document.body.contains(createdIframe)).toBeTrue();

      // Trigger afterprint -> cleans up immediately
      win.dispatchEvent(new Event('afterprint'));
      expect(document.body.contains(createdIframe)).toBeFalse();

      // Verify 60s fallback removes iframe if afterprint never fires
      printParentReport(report, true);
      const secondIframe = Array.from(document.querySelectorAll('iframe[aria-hidden="true"]')).pop() as HTMLIFrameElement;
      spyOn(secondIframe.contentWindow!, 'print');
      jasmine.clock().tick(59_000);
      expect(document.body.contains(secondIframe)).toBeTrue();
      jasmine.clock().tick(1_500);
      expect(document.body.contains(secondIframe)).toBeFalse();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('should share via navigator.share when supported and fall back to safe WhatsApp window.open + clipboard otherwise', async () => {
    const report = buildMockReport();
    const shareText = buildParentReportShareText(report, true);
    expect(EMOJI_PATTERN.test(shareText)).toBeFalse();
    expect(shareText).not.toContain('حضور البث المباشر');

    // 1. Native Web Share path
    const originalShare = navigator.share;
    const shareSpy = jasmine.createSpy('share').and.resolveTo(undefined);
    Object.defineProperty(navigator, 'share', { value: shareSpy, configurable: true });
    const openSpy = spyOn(window, 'open');

    const nativeOutcome = await shareParentReport(report, true);
    expect(nativeOutcome.method).toBe('WEB_SHARE');
    expect(shareSpy).toHaveBeenCalledWith({
      title: 'تقرير ولي الأمر — سلمى محمود حسن',
      text: shareText
    });
    expect(openSpy).not.toHaveBeenCalled();

    // 2. AbortError must cancel cleanly without opening WhatsApp
    shareSpy.and.rejectWith(Object.assign(new Error('User cancelled'), { name: 'AbortError' }));
    const cancelOutcome = await shareParentReport(report, true);
    expect(cancelOutcome.method).toBe('CANCELLED');
    expect(openSpy).not.toHaveBeenCalled();

    // 3. Fallback path (no navigator.share) -> clipboard + WhatsApp with noopener,noreferrer
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const writeTextSpy = typeof navigator.clipboard?.writeText === 'function'
      ? spyOn(navigator.clipboard, 'writeText').and.resolveTo(undefined)
      : null;

    const fallbackOutcome = await shareParentReport(report, true);
    expect(fallbackOutcome.method).toBe('WHATSAPP');
    if (writeTextSpy) {
      expect(writeTextSpy).toHaveBeenCalledWith(shareText);
    }
    expect(openSpy).toHaveBeenCalledWith(
      `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      '_blank',
      'noopener,noreferrer'
    );

    Object.defineProperty(navigator, 'share', { value: originalShare, configurable: true });
  });
});
