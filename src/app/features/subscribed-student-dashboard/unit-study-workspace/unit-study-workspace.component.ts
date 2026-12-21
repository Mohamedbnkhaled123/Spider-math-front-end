import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  effect,
  signal,
  computed,
  inject,
  viewChild,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { map, Subscription } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ProtectedYoutubePlayerComponent } from '../../../shared/components/protected-youtube-player/protected-youtube-player.component';
import { ProtectedPdfCanvasComponent } from '../../../shared/components/protected-pdf-canvas/protected-pdf-canvas.component';
import { AssessmentActionCtaComponent } from './assessment-action-cta/assessment-action-cta.component';
import { UnitAssessmentsGridComponent } from './unit-assessments-grid/unit-assessments-grid.component';
import { UnitLessonsDirectoryComponent } from './unit-lessons-directory/unit-lessons-directory.component';
import { UnitPlaylistSidebarComponent } from './unit-playlist-sidebar/unit-playlist-sidebar.component';
import {
  extractLecturePdfAttachments,
  resolveActivePdfAttachment,
  resolveAssessmentsForLecture
} from './unit-study-workspace.utils';
import { AuthService } from '../../../core/auth/auth.service';
import {
  sanitizeEnglishText,
  pickLocalizedLabel,
  formatLocalizedDuration
} from '../../../core/utils/bilingual-display.util';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { LessonLectureItem, UnitWorkspaceData, UnitAssessmentItem } from './unit-study-workspace.models';
import { IPlaybackProgress } from '../../../shared/components/protected-youtube-player/protected-youtube-player.models';
import { getUnitMathTheme } from '../../../core/utils/unit-math-art.util';
import { SwrCacheService } from '../../../core/services/swr-cache.service';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Unit Study Workspace Component
 * 
 * Mounts:
 * - ProtectedYoutubePlayerComponent with anti-tamper watermark & 85% XP celebration
 * - ProtectedPdfCanvasComponent with Google Drive stream & conditional print blocking
 * - Interactive Lecture Selector Playlist & Quiz Launchers
 * - Connected directly to MongoDB Atlas with Zero Mock Data
 */
@Component({
  selector: 'app-unit-study-workspace',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    ProtectedYoutubePlayerComponent,
    ProtectedPdfCanvasComponent,
    AssessmentActionCtaComponent,
    UnitAssessmentsGridComponent,
    UnitLessonsDirectoryComponent,
    UnitPlaylistSidebarComponent
  ],
  templateUrl: './unit-study-workspace.component.html',
  styleUrls: ['./unit-study-workspace.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UnitStudyWorkspaceComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private pendingReloadLectureId: string | null = null;
  private pendingReloadTab: 'video' | 'pdf' | null = null;
  private hasInitializedReloadSync = false;
  private querySub?: Subscription;
  private curriculumSub?: Subscription;
  private playbackTokenSub?: Subscription;
  fallbackLectureId: string | null = null;
  readonly lectureViewport = viewChild<ElementRef<HTMLElement>>('lectureViewport');

  // Active view tab: video lecture or PDF handout
  readonly activeTab = signal<'video' | 'pdf'>('video');
  readonly playlistFilter = signal<'ALL' | 'VIDEOS' | 'FILES'>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly playbackToken = signal<string>('');
  readonly initialWatchedBitmap = signal<string>('');
  readonly isLectureLocked = signal<boolean>(false);
  readonly returnToHome = computed<boolean>(() => this.route.snapshot.queryParamMap.get('returnToHome') === 'true');

  readonly mathTheme = computed(() => {
    return getUnitMathTheme(this.workspaceData());
  });
  readonly isAssessmentsOnly = computed(() => this.workspaceData().accessScope === 'ASSESSMENTS_ONLY');
  readonly isMixedUnit = computed(() => {
    const lecs = this.workspaceData().lectures || [];
    const hasVideo = lecs.some((l) => Boolean(l.encryptedVideoId || (l.videoDurationSec && l.videoDurationSec > 0)));
    const hasPdfOnly = lecs.some((l) => !l.encryptedVideoId && (!l.videoDurationSec || l.videoDurationSec <= 0) && Boolean(l.googleDrivePdfFileId));
    return hasVideo && hasPdfOnly;
  });
  readonly filteredPlaylistLectures = computed(() => {
    const lecs = this.workspaceData().lectures || [];
    const filter = this.playlistFilter();
    if (filter === 'VIDEOS') {
      return lecs.filter((l) => Boolean(l.encryptedVideoId || (l.videoDurationSec && l.videoDurationSec > 0)));
    }
    if (filter === 'FILES') {
      return lecs.filter((l) => !l.encryptedVideoId && (!l.videoDurationSec || l.videoDurationSec <= 0));
    }
    return lecs;
  });

  /**
   * General unit assessments that are NOT already linked to a specific lecture in this unit,
   * preventing lecture quizzes from repeating twice inside the unit workspace.
   */
  readonly generalUnitAssessments = computed(() => {
    const lectures = this.workspaceData().lectures || [];
    const lectureIds = new Set(lectures.map((l) => l._id));
    const linkedIds = new Set<string>();
    for (const lec of lectures) {
      for (const id of lec.assessmentIds || []) linkedIds.add(id);
      if (lec.assessmentId) linkedIds.add(lec.assessmentId);
    }
    return (this.workspaceData().assessments || []).filter((a) => {
      if (a.lectureId && lectureIds.has(a.lectureId)) return false;
      if (linkedIds.has(a._id)) return false;
      return true;
    });
  });

  // Workspace Data
  readonly workspaceData = signal<UnitWorkspaceData>({
    unitId: '',
    titleAr: '',
    titleEn: '',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    term: 'TERM_1',
    lectures: [],
    assessments: []
  });

  // Selected lecture & PDF file signals
  readonly selectedLectureId = signal<string>('');
  readonly selectedPdfFileId = signal<string>('');

  // Currently active lecture (explicitly chosen by student or via ?lectureId= query param)
  readonly activeLecture = computed<LessonLectureItem | null>(() => {
    const list = this.workspaceData().lectures;
    const currentId = this.selectedLectureId();
    return currentId ? (list.find((l) => l._id === currentId) ?? null) : null;
  });

  readonly activePdfAttachment = computed(() =>
    resolveActivePdfAttachment(this.activeLecture(), this.selectedPdfFileId())
  );

  readonly isActiveLectureLockedByQuiz = computed<boolean>(() =>
    Boolean(this.activeLecture()?.lockedByQuiz)
  );

  readonly activeBlockingAssessments = computed(() =>
    this.activeLecture()?.blockingAssessments || []
  );

  constructor() {
    effect(() => {
      const unitId = this.workspaceData().unitId;
      const lectureId = this.selectedLectureId();
      const tab = this.activeTab();
      const filter = this.playlistFilter();
      if (!this.hasInitializedReloadSync || !unitId) return;
      this.reloadState.saveViewState(`student_unit_workspace:${unitId}`, {
        selectedLectureId: lectureId || this.pendingReloadLectureId || null,
        activeTab: lectureId ? tab : (this.pendingReloadTab ?? tab),
        playlistFilter: filter
      });
    });
  }

  sanitizeUnitIdAndExtractFallback(rawId: string | null): { unitId: string; fallbackLectureId: string | null } {
    if (!rawId) {
      return { unitId: '', fallbackLectureId: null };
    }

    let unitId = rawId;
    let fallbackLectureId: string | null = null;

    if (rawId.includes('?') || /%3f/i.test(rawId)) {
      const matchIndex = rawId.includes('?') ? rawId.indexOf('?') : rawId.search(/%3f/i);
      unitId = rawId.substring(0, matchIndex);
      const rest = rawId.substring(matchIndex + (rawId[matchIndex] === '?' ? 1 : 3));

      try {
        const decoded = decodeURIComponent(rest);
        const match = decoded.match(/(?:^|[&?])lectureId=([^&]+)/);
        if (match && match[1]) {
          fallbackLectureId = match[1];
        }
      } catch {
        const match = rest.match(/lectureId(?:=|%3D)([^&%]+)/i);
        if (match && match[1]) {
          fallbackLectureId = match[1];
        }
      }
    }

    return { unitId, fallbackLectureId };
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const rawId = this.route.snapshot.paramMap.get('id');
    const { unitId, fallbackLectureId } = this.sanitizeUnitIdAndExtractFallback(rawId);
    if (fallbackLectureId && !this.route.snapshot.queryParams['lectureId']) {
      this.fallbackLectureId = fallbackLectureId;
    }

    // Subscribe to query parameters to handle navigation to a specific lecture
    this.querySub = this.route.queryParams.subscribe((params) => {
      const targetLecId = params['lectureId'] || this.fallbackLectureId;
      if (targetLecId) {
        const lectures = this.workspaceData().lectures;
        if (lectures && lectures.length > 0) {
          const found = lectures.find((l) => l._id === targetLecId);
          if (found && this.selectedLectureId() !== found._id) {
            this.selectLecture(found._id, true);
          }
        }
      }
    });

    if (unitId) {
      const saved = this.reloadState.readReloadViewState<{
        selectedLectureId?: string | null;
        activeTab?: 'video' | 'pdf';
        playlistFilter?: 'ALL' | 'VIDEOS' | 'FILES';
      }>(`student_unit_workspace:${unitId}`);
      if (saved) {
        if (saved.playlistFilter) this.playlistFilter.set(saved.playlistFilter);
        if (saved.selectedLectureId) this.pendingReloadLectureId = saved.selectedLectureId;
        if (saved.activeTab) this.pendingReloadTab = saved.activeTab;
      }
      this.hasInitializedReloadSync = true;
      this.loadUnitCurriculum(unitId);
    }
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
    this.curriculumSub?.unsubscribe();
    this.playbackTokenSub?.unsubscribe();
  }

  loadUnitCurriculum(unitId: string): void {
    const { unitId: cleanUnitId, fallbackLectureId } = this.sanitizeUnitIdAndExtractFallback(unitId);
    if (fallbackLectureId && !this.route.snapshot.queryParams['lectureId'] && !this.fallbackLectureId) {
      this.fallbackLectureId = fallbackLectureId;
    }
    const targetUnitId = cleanUnitId || unitId;
    const cacheKey = `unit_contents_${targetUnitId}`;
    this.curriculumSub?.unsubscribe();
    this.isLoading.set(true);

    const fetcher$ = this.http
      .get<{ success: boolean; data: any }>(`/api/v1/units/${targetUnitId}/curriculum-contents`)
      .pipe(map((res) => this.mapWorkspacePayload(res, targetUnitId)));

    this.curriculumSub = this.swrCache.execute<UnitWorkspaceData>(cacheKey, fetcher$, {
      onData: (workspace, fromCache) => {
        const previousSelectedId = this.selectedLectureId();
        const previousLocked = this.isLectureLocked();
        this.workspaceData.set(workspace);
        this.isLoading.set(false);
        if (workspace.lectures?.length > 0) {
          const queryLecId = this.route.snapshot.queryParams['lectureId'] || this.fallbackLectureId;
          const reloadLecId = !queryLecId ? this.pendingReloadLectureId : null;
          const currentId = fromCache ? '' : previousSelectedId;
          const target =
            (queryLecId ? workspace.lectures.find(l => l._id === queryLecId) : null) ||
            (reloadLecId ? workspace.lectures.find(l => l._id === reloadLecId) : null) ||
            (currentId ? workspace.lectures.find(l => l._id === currentId) : null) ||
            null;
          if (target) {
            const sameLectureOnRevalidate = !fromCache && previousSelectedId === target._id;
            const lockStatusChanged = previousLocked !== (target.isAccessible === false);
            if (!sameLectureOnRevalidate || lockStatusChanged) {
              const restoringFromReload = Boolean(reloadLecId && target._id === reloadLecId);
              this.selectLecture(target._id, !!queryLecId);
              if (restoringFromReload) {
                this.pendingReloadLectureId = null;
                if (this.pendingReloadTab) {
                  this.activeTab.set(this.pendingReloadTab);
                  this.pendingReloadTab = null;
                }
                this.scrollRestoration.notifyDynamicViewRestored();
              }
            }
          }
        }
      },
      onFinally: () => {
        this.isLoading.set(false);
      }
    });
  }

  private mapWorkspacePayload(res: { success: boolean; data: any }, targetUnitId: string): UnitWorkspaceData {
    const unit = res?.data?.unit;
    const isSubscribed = !!res?.data?.isSubscribed;
    const accessScope = res?.data?.accessScope as ('FULL' | 'ASSESSMENTS_ONLY' | undefined);
    const rawLectures = res?.data?.lectures || [];
    const rawAssessments = res?.data?.assessments || [];

    const mappedLectures: LessonLectureItem[] = rawLectures.map((l: any, idx: number) => {
      const linkedAsms = rawAssessments.filter((a: any) =>
        (a.lecture_id && (a.lecture_id._id || a.lecture_id).toString() === l._id?.toString()) ||
        (a.lectureId && a.lectureId.toString() === l._id?.toString())
      );
      const linkedAsm = linkedAsms[0];
      const assessmentIds: string[] = Array.isArray(l.linked_assessment_ids) && l.linked_assessment_ids.length > 0
        ? l.linked_assessment_ids.map((id: any) => id.toString())
        : linkedAsms.map((a: any) => (a._id || a.id).toString());
      const assessmentId = l.linked_assessment_id || l.assessmentId || (linkedAsm ? (linkedAsm._id || linkedAsm.id) : undefined) || assessmentIds[0];
      const hasVideo = !!(l.youtube_video_id || l.youtube_encrypted_id || l.youtube_url || l.encryptedVideoId || l.youtubeUrl);
      const durMinutes = hasVideo ? (l.video_duration_sec ? Math.max(1, Math.round(l.video_duration_sec / 60)) : (l.duration_minutes || 0)) : 0;
      const durSec = hasVideo ? (l.video_duration_sec || (durMinutes ? durMinutes * 60 : 0)) : 0;
      const lockedByQuiz = Boolean(l.lockedByQuiz || l.lockReason === 'QUIZ_REQUIRED');
      const isAccessible = lockedByQuiz
        ? false
        : (l.isAccessible !== undefined ? !!l.isAccessible : (isSubscribed || !!l.is_free_trial || !!l.is_free || !!l.isFreeTrial || !!l.isFree));
      return {
        _id: l._id,
        order: l.order_index ?? idx + 1,
        titleAr: l.lecture_title_ar || l.title_ar,
        titleEn: (l.lecture_title_en || l.title_en || l.lecture_title_ar || l.title_ar || '').trim() || `Lecture ${l.order_index ?? idx + 1}`,
        durationMinutes: durMinutes,
        videoDurationSec: durSec,
        encryptedVideoId: hasVideo ? (l.youtube_video_id || l.youtube_encrypted_id || l.encryptedVideoId || '') : '',
        googleDrivePdfFileId: l.google_drive_pdf_id || l.pdf_materials?.[0]?.storage_file_id || l.pdf_materials?.[0]?._id?.toString() || '',
        pdfMaterials: extractLecturePdfAttachments(l, l.lecture_title_ar || l.title_ar || `Lecture ${idx + 1}`),
        isPrintAllowed: l.is_print_allowed !== undefined ? !!l.is_print_allowed : !!l.pdf_materials?.[0]?.is_print_allowed,
        watchPercentage: hasVideo ? (l.watchPercentage || 0) : 0,
        isCompleted: !!l.isCompleted,
        hasAssessment: assessmentIds.length > 0 || !!assessmentId,
        assessmentId,
        assessmentIds,
        isAccessible,
        isFreeTrial: !!(l.is_free_trial || l.is_free || l.isFreeTrial || l.isFree),
        lockedByQuiz,
        lockReason: l.lockReason ?? (lockedByQuiz ? 'QUIZ_REQUIRED' : isAccessible ? null : 'SUBSCRIPTION_REQUIRED'),
        blockingAssessments: Array.isArray(l.blockingAssessments) ? l.blockingAssessments : []
      };
    }).sort((a: LessonLectureItem, b: LessonLectureItem) => (a.order ?? 0) - (b.order ?? 0));

    const mappedAssessments: UnitAssessmentItem[] = rawAssessments.map((a: any) => {
      const matchedLec = rawLectures.find((l: any) =>
        (a.lecture_id && (a.lecture_id._id || a.lecture_id).toString() === l._id?.toString()) ||
        (a.lectureId && a.lectureId.toString() === l._id?.toString())
      );
      const lectureIdStr = a.lecture_id ? (a.lecture_id._id || a.lecture_id).toString() : (a.lectureId || null);
      const requiresPassToUnlockNext = a.requires_pass_to_unlock_next !== false && a.requiresPassToUnlockNext !== false;
      const hasUnlimitedAttempts =
        a.hasUnlimitedAttempts !== undefined
          ? !!a.hasUnlimitedAttempts
          : Boolean(lectureIdStr && requiresPassToUnlockNext);
      return {
        _id: a._id,
        lectureId: lectureIdStr,
        lectureTitle: matchedLec ? (matchedLec.lecture_title_ar || matchedLec.title_ar || matchedLec.title) : (a.lecture_id?.lecture_title_ar || null),
        titleAr: a.title_ar,
        titleEn: sanitizeEnglishText(a.title_en, a.title_ar, 'Assessment'),
        assessmentType: a.assessment_type || 'QUIZ',
        totalPoints: a.total_points || 0,
        timeLimitMinutes: a.time_limit_minutes || 30,
        maxAttempts: a.max_attempts || 1,
        isFree: !!(a.is_free ?? a.isFree),
        isAccessible: a.isAccessible !== undefined ? !!a.isAccessible : (isSubscribed || !!(a.is_free ?? a.isFree) || !!a.is_placement_test),
        requiresPassToUnlockNext,
        hasUnlimitedAttempts,
        availableFrom: a.available_from,
        availableUntil: a.available_until,
        studentAttemptStatus: a.studentAttemptStatus
      };
    });

    return {
      unitId: unit?._id || targetUnitId,
      titleAr: unit?.title_ar || '',
      titleEn: sanitizeEnglishText(unit?.title_en, unit?.title_ar, 'Study Unit'),
      curriculum: unit?.curriculum || 'EGYPTIAN',
      gradeLevel: unit?.grade_level || 'SEC_3',
      term: unit?.academic_term || 'TERM_1',
      isSubscribed,
      accessScope,
      lectures: mappedLectures,
      assessments: mappedAssessments
    };
  }

  selectLecture(lectureId: string, scrollIntoView: boolean = false): void {
    const targetLecture = this.workspaceData().lectures.find(l => l._id === lectureId);
    const shouldFetchPlayback = !(targetLecture && targetLecture.isAccessible === false) && !(!targetLecture?.encryptedVideoId && targetLecture?.googleDrivePdfFileId);

    this.viewTransition.run(() => {
      this.selectedLectureId.set(lectureId);
      this.initialWatchedBitmap.set('');
      this.selectedPdfFileId.set(targetLecture?.pdfMaterials?.[0]?.fileId || targetLecture?.googleDrivePdfFileId || '');
      if (targetLecture && targetLecture.isAccessible === false) {
        this.isLectureLocked.set(true);
        this.playbackToken.set('');
        return;
      }
      this.isLectureLocked.set(false);
      if (!targetLecture?.encryptedVideoId && targetLecture?.googleDrivePdfFileId) {
        this.activeTab.set('pdf');
        this.playbackToken.set('');
      } else {
        this.activeTab.set('video');
        if (targetLecture?.encryptedVideoId) {
          this.playbackToken.set(targetLecture.encryptedVideoId);
        }
      }
    });

    if (shouldFetchPlayback) {
      this.fetchPlaybackToken(lectureId);
    }
    if (scrollIntoView) {
      this.scrollPlayerIntoView();
    }
  }

  clearSelectedLecture(): void {
    this.fallbackLectureId = null;
    this.playbackTokenSub?.unsubscribe();
    this.viewTransition.run(() => {
      this.selectedLectureId.set('');
      this.playbackToken.set('');
      this.initialWatchedBitmap.set('');
      this.isLectureLocked.set(false);
    });
    if (isPlatformBrowser(this.platformId) && this.route.snapshot.queryParams['lectureId']) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { lectureId: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
  }

  private scrollPlayerIntoView(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const scrollFn = () => {
      const target = this.lectureViewport()?.nativeElement || document.getElementById('lecture-viewport');
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => scrollFn());
    } else {
      setTimeout(scrollFn, 0);
    }
  }

  fetchPlaybackToken(lectureId: string): void {
    this.playbackTokenSub?.unsubscribe();
    this.playbackTokenSub = this.http.get<{ success: boolean; data: any }>(`/api/v1/lectures/${lectureId}/secure-playback`).subscribe({
      next: (res) => {
        if (this.selectedLectureId() !== lectureId) return;
        this.isLectureLocked.set(false);
        this.initialWatchedBitmap.set(typeof res?.data?.watchedChunksBitmap === 'string' ? res.data.watchedChunksBitmap : '');
        if (res?.data?.videoId) {
          this.playbackToken.set(res.data.videoId);
        } else if (res?.data?.sessionVideoToken) {
          this.playbackToken.set(res.data.sessionVideoToken);
        }
      },
      error: (err) => {
        if (this.selectedLectureId() !== lectureId) return;
        this.playbackToken.set('');
        if (err?.status === 403) {
          const details = err?.error?.error?.details || err?.error?.details;
          if (details?.lockReason === 'QUIZ_REQUIRED') {
            this.workspaceData.update((data) => ({
              ...data,
              lectures: data.lectures.map((lec) =>
                lec._id === lectureId
                  ? {
                      ...lec,
                      isAccessible: false,
                      lockedByQuiz: true,
                      lockReason: 'QUIZ_REQUIRED',
                      blockingAssessments: Array.isArray(details.blockingAssessments)
                        ? details.blockingAssessments
                        : lec.blockingAssessments || []
                    }
                  : lec
              )
            }));
          }
          this.isLectureLocked.set(true);
        }
      }
    });
  }

  setTab(tab: 'video' | 'pdf'): void {
    if (this.activeTab() === tab) return;
    this.viewTransition.run(() => this.activeTab.set(tab));
  }

  selectPdfFile(fileId: string): void {
    this.selectedPdfFileId.set(fileId);
  }

  onChunkWatched(chunkIndex: number): void {
    // Progress emitted from ProtectedYoutubePlayerComponent
  }

  onProgressUpdated(progress: IPlaybackProgress): void {
    const activeId = this.selectedLectureId();
    if (!activeId) return;
    this.workspaceData.update(data => ({
      ...data,
      lectures: data.lectures.map(lec =>
        lec._id === activeId
          ? { ...lec, watchPercentage: progress.watchPercentage, isCompleted: progress.isCompleted || lec.isCompleted }
          : lec
      )
    }));
  }

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }

  getAssessmentForLecture(assessmentId?: string): UnitAssessmentItem | undefined {
    if (!assessmentId) return undefined;
    return this.workspaceData().assessments.find(a => a._id === assessmentId);
  }

  getAssessmentsForLecture(lec: LessonLectureItem): UnitAssessmentItem[] {
    return resolveAssessmentsForLecture(lec, this.workspaceData().assessments);
  }

  async startAssessment(assessmentId: string, title?: string, returnHome?: boolean): Promise<void> {
    const asm = this.getAssessmentForLecture(assessmentId) || this.workspaceData().assessments.find(a => a._id === assessmentId);
    const displayTitle = title || this.pickText(asm?.titleAr, asm?.titleEn, '');

    const confirmed = await this.confirmDialogService.confirm({
      title: this.langService.isArabic() ? 'بدء الاختبار' : 'Start Exam',
      message: this.langService.isArabic()
        ? `بدء الاختبار${displayTitle ? ` "${displayTitle}"` : ''} الآن؟ يبدأ الوقت فور الدخول.`
        : `Start ${displayTitle ? `"${displayTitle}"` : 'exam'} now? Timer begins immediately.`,
      confirmLabel: this.langService.isArabic() ? 'ابدأ الآن' : 'Start Now',
      cancelLabel: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      icon: 'play-circle',
      isDestructive: false
    });

    if (confirmed) {
      const qp = returnHome ? { returnToHome: 'true' } : undefined;
      this.router.navigate(['/student/assessments', assessmentId], { queryParams: qp });
    }
  }
}
