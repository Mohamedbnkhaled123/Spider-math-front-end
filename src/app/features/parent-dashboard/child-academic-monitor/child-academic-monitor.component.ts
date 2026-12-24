import { Component, ChangeDetectionStrategy, OnDestroy, input, signal, computed, effect, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ParentPortalApiService } from '../services/parent-portal-api.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { EMPTY, Subscription, finalize, of, switchMap } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  EnrolledUnitCardComponent,
  IEnrolledUnitCardData
} from '../../../shared/components/enrolled-unit-card/enrolled-unit-card.component';
import { YoutubeSolutionModalComponent } from '../../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { XpSourceBreakdownComponent } from '../../../shared/components/xp-source-breakdown/xp-source-breakdown.component';
import { LiveAttendanceCardComponent } from '../../../shared/components/live-attendance-card/live-attendance-card.component';
import { curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ChildAcademicReport, ChildSubmissionSummary, ChildUnitWatchMetric, IParentInsights } from './child-academic-monitor.models';
import { ChildSubmissionsReportComponent } from './child-submissions-report/child-submissions-report.component';
import { ParentInsightsPanelComponent } from './parent-insights-panel/parent-insights-panel.component';
import { printParentReport } from './parent-pdf-report.util';
import { shareParentReport } from './parent-report-share.util';
import { formatLastSeen } from '../../../core/utils/last-seen.util';
import {
  hasArabicChars,
  sanitizeEnglishText,
  pickLocalizedLabel,
  formatLocalizedDuration
} from '../../../core/utils/bilingual-display.util';
import {
  extractYoutubeVideoId,
  isYoutubeCommunityPost,
  safeYoutubeEmbedUrl
} from '../../../core/utils/youtube-url.util';
import { isUnitContentEmpty } from '../../../core/utils/unit-math-art.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Child Academic Monitor Component
 * Real-Time Presence Sonar Radar, Lecture Watch %, Subscription Expiry & Mistake Review
 */
@Component({
  selector: 'app-child-academic-monitor',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    EnrolledUnitCardComponent,
    YoutubeSolutionModalComponent,
    XpSourceBreakdownComponent,
    LiveAttendanceCardComponent,
    ChildSubmissionsReportComponent,
    ParentInsightsPanelComponent
  ],
  templateUrl: './child-academic-monitor.component.html',
  styleUrl: './child-academic-monitor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChildAcademicMonitorComponent implements OnDestroy {
  readonly childId = input.required<string>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly parentApi = inject(ParentPortalApiService);
  private readonly discoveryService = inject(PublicDiscoveryService, { optional: true });
  private readonly swrCache = inject(SwrCacheService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);

  private reportSub?: Subscription;
  private shareFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private activeChildRequestId = '';

  readonly isLoading = signal<boolean>(false);
  readonly report = signal<ChildAcademicReport | null>(null);
  readonly expandedUnitId = signal<string | null>(null);
  readonly shareFeedback = signal<string | null>(null);

  readonly enrolledUnitCards = computed<Array<{ raw: ChildUnitWatchMetric; card: IEnrolledUnitCardData }>>(() => {
    const rep = this.report();
    if (!rep) return [];
    return rep.units.map((u) => ({
      raw: u,
      card: {
        id: u.unitId,
        titleAr: u.unitTitleAr,
        titleEn: u.unitTitleEn,
        watchPercentage: u.watchPercentage,
        completedLectures: u.completedLectures,
        totalLectures: u.totalLectures,
        totalQuizzes: u.totalQuizzes ?? 0,
        accessScope: u.accessScope ?? null,
        isExpired: u.isExpired,
        lectures: (u.lectures || []).map((lec) => ({
          id: lec.lectureId,
          order: lec.order,
          titleAr: lec.titleAr,
          titleEn: lec.titleEn,
          hasVideo: lec.hasVideo,
          hasPdf: lec.hasPdf,
          pdfPagesCount: lec.pdfPagesCount,
          videoDurationSec: lec.videoDurationSec,
          watchPercentage: lec.watchPercentage,
          isCompleted: lec.isCompleted
        }))
      }
    }));
  });

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      const id = this.childId();
      const saved = id
        ? this.reloadState.readReloadViewState<{ expandedUnitId?: string | null }>(`parent_child_monitor:${id}`)
        : null;
      this.expandedUnitId.set(saved?.expandedUnitId ?? null);
      this.activeInPlatformSolution.set(null);
      if (id) {
        this.fetchAcademicReport(id);
      } else {
        this.reportSub?.unsubscribe();
        this.activeChildRequestId = '';
        this.report.set(null);
      }
    });

    effect(() => {
      const id = this.childId();
      const expanded = this.expandedUnitId();
      if (!id || !isPlatformBrowser(this.platformId)) return;
      this.reloadState.saveViewState(`parent_child_monitor:${id}`, { expandedUnitId: expanded });
    });
  }

  ngOnDestroy(): void {
    this.reportSub?.unsubscribe();
    if (this.shareFeedbackTimer !== null) {
      clearTimeout(this.shareFeedbackTimer);
      this.shareFeedbackTimer = null;
    }
  }

  fetchAcademicReport(studentId: string): void {
    const cacheKey = `child_report_${studentId}`;
    this.reportSub?.unsubscribe();
    this.activeChildRequestId = studentId;

    if (!this.swrCache.has(cacheKey)) {
      this.report.set(null);
    }
    this.isLoading.set(true);

    const fetcher$ = this.parentApi
      .getChildFullReport(studentId)
      .pipe(
        switchMap((res) => {
          if (this.activeChildRequestId !== studentId) {
            return EMPTY;
          }
          const data = res?.data || res;
          if (!data) {
            if (!this.swrCache.has(cacheKey)) {
              this.report.set(null);
            }
            return EMPTY;
          }
          return of(this.mapAcademicReportPayload(data, studentId));
        }),
        finalize(() => {
          if (this.activeChildRequestId === studentId) {
            this.isLoading.set(false);
          }
        })
      );

    this.reportSub = this.swrCache.execute<ChildAcademicReport>(cacheKey, fetcher$, {
      onData: (mappedReport) => {
        if (this.activeChildRequestId !== studentId) return;
        this.report.set(mappedReport);
        this.isLoading.set(false);
      },
      onError: () => {
        if (this.activeChildRequestId !== studentId) return;
        this.report.set(null);
      }
    });
  }

  private mapAcademicReportPayload(data: any, studentId: string): ChildAcademicReport {
    const rawSubmissions = data.submissions || data.gradedAssessments || [];
    const mappedSubmissions: ChildSubmissionSummary[] = rawSubmissions.map((s: any) => {
      let category: 'QUIZ' | 'HOMEWORK' | 'EXAM' = 'QUIZ';
      const typeStr = (s.assessmentType || s.type || '').toUpperCase();
      const titleAr = (s.titleAr || s.assessmentTitleAr || '').toLowerCase();
      const titleEn = (s.titleEn || s.assessmentTitleEn || '').toLowerCase();

      if (
        typeStr === 'HOMEWORK' ||
        typeStr === 'ASSIGNMENT' ||
        s.isHomework ||
        titleAr.includes('واجب') ||
        titleAr.includes('تطبيق') ||
        titleEn.includes('homework') ||
        titleEn.includes('assignment')
      ) {
        category = 'HOMEWORK';
      } else if (
        typeStr === 'EXAM' ||
        typeStr === 'COMPREHENSIVE' ||
        typeStr === 'FINAL' ||
        titleAr.includes('شامل') ||
        titleAr.includes('نهائي') ||
        titleAr.includes('امتحان') ||
        titleEn.includes('exam') ||
        titleEn.includes('comprehensive') ||
        titleEn.includes('final')
      ) {
        category = 'EXAM';
      }

      const isResultLocked = Boolean(s.isResultLocked || s.status === 'RESULT_LOCKED');
      return {
        submissionId: s.submissionId || s._id,
        assessmentTitleAr: s.titleAr || s.assessmentTitleAr || 'تقييم دراسي',
        assessmentTitleEn: sanitizeEnglishText(s.titleEn || s.assessmentTitleEn, s.titleAr || s.assessmentTitleAr, 'Assessment'),
        unitTitleAr: s.unitTitleAr || 'تقييم عام',
        unitTitleEn: sanitizeEnglishText(s.unitTitleEn, s.unitTitleAr, 'General Assessment'),
        unitId: s.unitPackageId || s.unitId,
        category,
        scorePercentage: isResultLocked ? null : (s.percentage ?? s.scorePercentage ?? 0),
        finalTotalScore: isResultLocked ? null : (s.finalTotalScore ?? s.final_total_score ?? 0),
        maxScore: s.totalPoints ?? s.maxScore ?? 10,
        gradedAt: s.gradedAt || s.submittedAt || '',
        status: s.status || (s.result_visibility === 'HIDDEN_PENDING_TEACHER' ? 'PENDING_REVIEW' : 'PUBLISHED'),
        isPendingReview: !isResultLocked && (s.isPendingReview ?? (s.result_visibility === 'HIDDEN_PENDING_TEACHER')),
        isInProgress: s.isInProgress ?? (s.sync_queue_status === 'IN_PROGRESS'),
        isResultLocked,
        resultLockedUntil: s.resultLockedUntil || s.result_locked_until || null,
        teacherNote: isResultLocked ? undefined : (s.teacherFeedbackNotes || s.teacherNote),
        mistakeCases: isResultLocked
          ? []
          : (s.customMistakeCases || s.mistakeCases || []).map((m: any, idx: number) => ({
              questionOrder: m.questionOrder ?? idx + 1,
              errorNote: m.errorNote || m.error_note || '',
              youtubeSolutionUrl: m.youtubeSolutionUrl || m.youtube_solution_url
            }))
      };
    });

    const rawUnits = data.activeSubscriptions || data.units || [];
    const mappedUnits: ChildUnitWatchMetric[] = rawUnits
      .map((u: any, unitIdx: number) => ({
        unitId: u.unitPackageId || u.unitId || '',
        order: u.unitOrder ?? u.order_index ?? u.order ?? unitIdx + 1,
        unitTitleAr: u.unitTitleAr || 'الوحدة الدراسية',
        unitTitleEn: sanitizeEnglishText(u.unitTitleEn, u.unitTitleAr, 'Course Unit'),
        watchPercentage: u.watchPercentage ?? 0,
        completedLectures: u.completedLectures ?? 0,
        totalLectures: u.totalLectures ?? 0,
        totalQuizzes: u.totalQuizzes ?? u.quizzes_count ?? u.total_assessments_count ?? 0,
        accessScope: u.accessScope ?? u.access_scope ?? null,
        subscriptionExpiresAt: '',
        subscriptionExpiresAtIso: undefined,
        isExpired: false,
        lectures: Array.isArray(u.lectures)
          ? u.lectures
              .map((lec: any, lecIdx: number) => {
                const hasVideo =
                  lec.hasVideo !== undefined
                    ? Boolean(lec.hasVideo)
                    : Boolean(
                        lec.encryptedVideoId ||
                          lec.youtube_video_id ||
                          lec.youtube_url ||
                          lec.youtubeUrl ||
                          lec.video_duration_sec
                      );
                const hasPdf =
                  lec.hasPdf !== undefined
                    ? Boolean(lec.hasPdf)
                    : Boolean(
                        lec.google_drive_pdf_id ||
                          lec.googleDrivePdfFileId ||
                          (Array.isArray(lec.pdf_materials) && lec.pdf_materials.length > 0)
                      );
                const pdfPagesCount = Number(lec.pdfPagesCount) || 0;
                const durMinutes = hasVideo
                  ? (lec.video_duration_sec ? Math.max(1, Math.round(lec.video_duration_sec / 60)) : (lec.durationMinutes || 0))
                  : 0;
                const durSec = hasVideo ? (lec.video_duration_sec || (durMinutes ? durMinutes * 60 : 0)) : 0;
                return {
                  lectureId: lec.lectureId || lec._id,
                  order: lec.order ?? lec.order_index ?? lecIdx + 1,
                  titleAr: lec.titleAr || lec.lecture_title_ar || 'محاضرة',
                  titleEn:
                    (lec.titleEn || lec.lecture_title_en || lec.titleAr || lec.lecture_title_ar || '').trim() ||
                    `Lecture ${lec.order ?? lecIdx + 1}`,
                  hasVideo,
                  hasPdf,
                  pdfPagesCount,
                  durationMinutes: durMinutes,
                  videoDurationSec: durSec,
                  isCompleted: hasVideo ? !!lec.isCompleted : false,
                  watchPercentage: hasVideo ? (lec.watchPercentage ?? 0) : 0
                };
              })
              .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
          : []
      }))
      .sort((a: ChildUnitWatchMetric, b: ChildUnitWatchMetric) => (a.order ?? 0) - (b.order ?? 0));

    const isOnline = !!data.presence?.isOnline;
    const lastSeenAt = data.presence?.lastSeenAt || data.student?.lastSeenAt || null;

    let activityTextAr = data.presence?.activityTextAr;
    let activityTextEn = data.presence?.activityTextEn;
    if (!activityTextAr) {
      if (data.presence?.activityType === 'WATCHING_LECTURE') {
        activityTextAr = data.presence.referenceTitle ? `يشاهد: ${data.presence.referenceTitle}` : 'يشاهد محاضرة';
        activityTextEn = data.presence.referenceTitle ? `Watching: ${data.presence.referenceTitle}` : 'Watching a lecture';
      } else if (data.presence?.activityType === 'SOLVING_ASSESSMENT') {
        activityTextAr = data.presence.referenceTitle ? `يحل: ${data.presence.referenceTitle}` : 'يحل تقييم';
        activityTextEn = data.presence.referenceTitle ? `Solving: ${data.presence.referenceTitle}` : 'Solving assessment';
      } else if (isOnline) {
        activityTextAr = 'متصل بالمنصة الآن';
        activityTextEn = 'Online on platform now';
      } else {
        activityTextAr = 'غير متصل حالياً';
        activityTextEn = 'Currently offline';
      }
    }

    const liveAttendance = data.liveAttendance?.isLiveMember ? data.liveAttendance : null;
    const rawInsights = data.insights as IParentInsights | null | undefined;
    const normalizedInsights: IParentInsights | null = rawInsights
      ? {
          ...rawInsights,
          commitment: {
            ...rawInsights.commitment,
            isLiveMember: Boolean(liveAttendance && rawInsights.commitment?.isLiveMember),
            liveAttendancePct:
              liveAttendance && rawInsights.commitment?.isLiveMember
                ? (rawInsights.commitment?.liveAttendancePct ?? liveAttendance.attendancePercentage ?? null)
                : null
          }
        }
      : null;

    const studentCurriculum = data.student?.curriculum;
    const studentGradeLevel = data.student?.gradeLevel ?? data.student?.grade_level;
    const resolvedTerm = curriculumHasTerms(
      studentCurriculum,
      studentGradeLevel,
      this.discoveryService?.curriculaTracks()
    )
      ? (data.student?.academicTerm ?? data.student?.academic_term ?? null)
      : null;

    return {
      studentId: data.student?.studentId || studentId,
      studentName: data.student?.fullName || data.studentName || 'الطالب',
      haCode: data.student?.studentCode || data.haCode || '',
      curriculum: studentCurriculum,
      gradeLevel: studentGradeLevel,
      academicTerm: resolvedTerm,
      presence: {
        isOnline,
        lastSeenAt,
        activityTextAr,
        activityTextEn,
        lastActiveTextAr: formatLastSeen(lastSeenAt, isOnline, true),
        lastActiveTextEn: formatLastSeen(lastSeenAt, isOnline, false)
      },
      overallWatchPercentage: data.attendanceMetrics?.overallWatchPercentage ?? data.overallWatchPercentage ?? 0,
      totalXp: data.student?.totalXp ?? data.totalXp ?? 0,
      xpBreakdown: data.xpBreakdown || null,
      liveAttendance,
      insights: normalizedInsights,
      units: mappedUnits,
      submissions: mappedSubmissions
    };
  }

  downloadParentReport(): void {
    const rep = this.report();
    if (!rep || !isPlatformBrowser(this.platformId)) return;
    printParentReport(rep, this.langService.isArabic());
  }

  async shareReportSummary(): Promise<void> {
    const rep = this.report();
    if (!rep || !isPlatformBrowser(this.platformId)) return;
    const isAr = this.langService.isArabic();
    const outcome = await shareParentReport(rep, isAr);
    if (outcome.method === 'WHATSAPP') {
      const message = outcome.copied
        ? (isAr ? 'تم نسخ ملخص التقرير وفتح واتساب' : 'Report summary copied and opened in WhatsApp')
        : (isAr ? 'تم فتح ملخص التقرير في واتساب' : 'Opened report summary in WhatsApp');
      this.shareFeedback.set(message);
      if (this.shareFeedbackTimer !== null) clearTimeout(this.shareFeedbackTimer);
      this.shareFeedbackTimer = setTimeout(() => {
        this.shareFeedbackTimer = null;
        this.shareFeedback.set(null);
      }, 4000);
    }
  }

  toggleUnitLectures(unitId: string): void {
    this.expandedUnitId.set(this.expandedUnitId() === unitId ? null : unitId);
  }

  readonly activeInPlatformSolution = signal<{
    rawUrl: string;
    embedUrl?: SafeResourceUrl | null;
    type: 'VIDEO' | 'POST';
    title: string;
  } | null>(null);

  openYoutubeSolution(url?: string | null): void {
    if (!url) return;
    const trimmed = url.trim();
    const videoId = extractYoutubeVideoId(trimmed);

    if (videoId) {
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: safeYoutubeEmbedUrl(videoId, this.sanitizer, { autoplay: true }),
        type: 'VIDEO',
        title: this.langService.isArabic() ? 'فيديو الحل' : 'Video Solution'
      });
    } else {
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: null,
        type: 'POST',
        title: this.langService.isArabic() ? 'منشور الحل' : 'Solution Post'
      });
    }
  }

  closeInPlatformSolution(): void {
    this.activeInPlatformSolution.set(null);
  }

  isYoutubePost(url?: string | null): boolean {
    return isYoutubeCommunityPost(url);
  }

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatUnitExpiryLabel(_unit: ChildUnitWatchMetric): string {
    return this.langService.isArabic() ? 'اشتراك مفعل' : 'Active Subscription';
  }

  isUnitEmpty(unit: ChildUnitWatchMetric): boolean {
    return isUnitContentEmpty(unit);
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }
}
