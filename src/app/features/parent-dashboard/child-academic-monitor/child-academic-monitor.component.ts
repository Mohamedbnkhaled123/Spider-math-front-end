import { Component, ChangeDetectionStrategy, OnDestroy, input, signal, computed, effect, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { EMPTY, Subscription, finalize, of, switchMap } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  EnrolledUnitCardComponent,
  IEnrolledUnitCardData
} from '../../../shared/components/enrolled-unit-card/enrolled-unit-card.component';
import { YoutubeSolutionModalComponent } from '../../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { ChildAcademicReport, ChildSubmissionSummary, ChildUnitWatchMetric } from './child-academic-monitor.models';
import { ChildSubmissionsReportComponent } from './child-submissions-report/child-submissions-report.component';
import { formatLastSeen } from '../../../core/utils/last-seen.util';
import {
  hasArabicChars,
  sanitizeEnglishText,
  pickLocalizedLabel,
  formatLocalizedDuration
} from '../../../core/utils/bilingual-display.util';
import {
  buildYoutubeEmbedUrl,
  extractYoutubeVideoId,
  isYoutubeCommunityPost
} from '../../../core/utils/youtube-url.util';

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
    ChildSubmissionsReportComponent
  ],
  templateUrl: './child-academic-monitor.component.html',
  styleUrl: './child-academic-monitor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChildAcademicMonitorComponent implements OnDestroy {
  readonly childId = input.required<string>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);

  private reportSub?: Subscription;
  private activeChildRequestId = '';

  readonly isLoading = signal<boolean>(false);
  readonly report = signal<ChildAcademicReport | null>(null);
  readonly expandedUnitId = signal<string | null>(null);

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
      this.expandedUnitId.set(null);
      this.activeInPlatformSolution.set(null);
      if (id) {
        this.fetchAcademicReport(id);
      } else {
        this.reportSub?.unsubscribe();
        this.activeChildRequestId = '';
        this.report.set(null);
      }
    });
  }

  ngOnDestroy(): void {
    this.reportSub?.unsubscribe();
  }

  fetchAcademicReport(studentId: string): void {
    const cacheKey = `child_report_${studentId}`;
    this.reportSub?.unsubscribe();
    this.activeChildRequestId = studentId;

    if (!this.swrCache.has(cacheKey)) {
      this.report.set(null);
    }
    this.isLoading.set(true);

    const fetcher$ = this.http
      .get<{ success?: boolean; data?: any } | any>(`/api/v1/parent/child/${studentId}/full-report`)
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

      return {
        submissionId: s.submissionId || s._id,
        assessmentTitleAr: s.titleAr || s.assessmentTitleAr || 'تقييم دراسي',
        assessmentTitleEn: sanitizeEnglishText(s.titleEn || s.assessmentTitleEn, s.titleAr || s.assessmentTitleAr, 'Assessment'),
        unitTitleAr: s.unitTitleAr || 'تقييم عام',
        unitTitleEn: sanitizeEnglishText(s.unitTitleEn, s.unitTitleAr, 'General Assessment'),
        unitId: s.unitPackageId || s.unitId,
        category,
        scorePercentage: s.percentage ?? s.scorePercentage ?? 0,
        finalTotalScore: s.finalTotalScore ?? s.final_total_score ?? 0,
        maxScore: s.totalPoints ?? s.maxScore ?? 10,
        gradedAt: s.gradedAt || s.submittedAt || '',
        status: s.status || (s.result_visibility === 'HIDDEN_PENDING_TEACHER' ? 'PENDING_REVIEW' : 'PUBLISHED'),
        isPendingReview: s.isPendingReview ?? (s.result_visibility === 'HIDDEN_PENDING_TEACHER'),
        isInProgress: s.isInProgress ?? (s.sync_queue_status === 'IN_PROGRESS'),
        teacherNote: s.teacherFeedbackNotes || s.teacherNote,
        mistakeCases: (s.customMistakeCases || s.mistakeCases || []).map((m: any, idx: number) => ({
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
        subscriptionExpiresAt: u.expiresAt
          ? new Date(u.expiresAt).toLocaleDateString(this.langService.isArabic() ? 'ar-EG' : 'en-US')
          : (u.subscriptionExpiresAt || ''),
        subscriptionExpiresAtIso: u.expiresAt || undefined,
        isExpired: u.isExpired ?? (u.daysRemaining !== undefined ? u.daysRemaining <= 0 : false),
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

    return {
      studentId: data.student?.studentId || studentId,
      studentName: data.student?.fullName || data.studentName || 'الطالب',
      haCode: data.student?.studentCode || data.haCode || '',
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
      units: mappedUnits,
      submissions: mappedSubmissions
    };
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
      const embedStr = buildYoutubeEmbedUrl(videoId, { autoplay: true });
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: embedStr ? this.sanitizer.bypassSecurityTrustResourceUrl(embedStr) : null,
        type: 'VIDEO',
        title: this.langService.isArabic() ? 'فيديو الحل' : 'Video Solution'
      });
    } else {
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: this.sanitizer.bypassSecurityTrustResourceUrl(trimmed),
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

  formatUnitExpiryLabel(unit: ChildUnitWatchMetric): string {
    const isAr = this.langService.isArabic();
    if (unit.isExpired) {
      return isAr ? 'الاشتراك منتهي' : 'Subscription Expired';
    }
    if (unit.subscriptionExpiresAtIso) {
      const formatted = new Date(unit.subscriptionExpiresAtIso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
      return isAr ? `ساري حتى ${formatted}` : `Valid until ${formatted}`;
    }
    if (unit.subscriptionExpiresAt && unit.subscriptionExpiresAt !== 'ساري') {
      if (isAr) return `ساري حتى ${unit.subscriptionExpiresAt}`;
      if (!hasArabicChars(unit.subscriptionExpiresAt)) return `Valid until ${unit.subscriptionExpiresAt}`;
    }
    return isAr ? 'ساري' : 'Active';
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }
}
