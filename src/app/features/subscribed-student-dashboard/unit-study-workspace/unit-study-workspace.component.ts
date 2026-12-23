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
import { map, Subscription } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ProtectedYoutubePlayerComponent } from '../../../shared/components/protected-youtube-player/protected-youtube-player.component';
import { ProtectedPdfCanvasComponent } from '../../../shared/components/protected-pdf-canvas/protected-pdf-canvas.component';
import { AssessmentActionCtaComponent } from './assessment-action-cta/assessment-action-cta.component';
import { UnitAssessmentsGridComponent } from './unit-assessments-grid/unit-assessments-grid.component';
import { UnitLessonsDirectoryComponent } from './unit-lessons-directory/unit-lessons-directory.component';
import { UnitPlaylistSidebarComponent } from './unit-playlist-sidebar/unit-playlist-sidebar.component';
import {
  applyQuizLockToLectureList,
  filterGeneralUnitAssessments,
  hasLessonPdfContent,
  hasLessonVideoContent,
  mapPlaybackPdfMaterials,
  mapUnitWorkspacePayload,
  parseUnitIdAndFallbackLecture,
  resolveActivePdfAttachment,
  resolveAssessmentsForLecture
} from './unit-study-workspace.utils';
import { AuthService } from '../../../core/auth/auth.service';
import {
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
import {
  computeNextWindowTransitionDelayMs,
  computeServerClockOffsetMs,
  getAuthoritativeNowMs,
  resolveExamTimeWindowState
} from '../../../core/utils/exam-time-window.util';
import { UnitsSubscriptionsService } from '../../../core/services/units-subscriptions.service';
import { LectureMediaService } from '../../../core/services/lecture-media.service';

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
  styleUrl: './unit-study-workspace.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UnitStudyWorkspaceComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly lectureMediaService = inject(LectureMediaService);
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
  private serverClockOffsetMs: number | null = null;
  private windowTransitionTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pdfCompleteSubs = new Map<string, Subscription>();
  private readonly acknowledgedPdfLectureIds = new Set<string>();
  fallbackLectureId: string | null = null;
  readonly lectureViewport = viewChild<ElementRef<HTMLElement>>('lectureViewport');

  // Active view tab: video lecture or PDF handout
  readonly activeTab = signal<'video' | 'pdf'>('video');
  readonly playlistFilter = signal<'ALL' | 'VIDEOS' | 'FILES'>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly isLoadingPlayback = signal<boolean>(false);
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
    const hasVideo = lecs.some((l) => hasLessonVideoContent(l));
    const hasPdfOnly = lecs.some((l) => !hasLessonVideoContent(l) && hasLessonPdfContent(l));
    return hasVideo && hasPdfOnly;
  });
  readonly filteredPlaylistLectures = computed(() => {
    const lecs = this.workspaceData().lectures || [];
    const filter = this.playlistFilter();
    if (filter === 'VIDEOS') {
      return lecs.filter((l) => hasLessonVideoContent(l));
    }
    if (filter === 'FILES') {
      return lecs.filter((l) => !hasLessonVideoContent(l));
    }
    return lecs;
  });

  /**
   * General unit assessments that are NOT already linked to a specific lecture in this unit,
   * preventing lecture quizzes from repeating twice inside the unit workspace.
   */
  readonly generalUnitAssessments = computed(() =>
    filterGeneralUnitAssessments(
      this.workspaceData().lectures || [],
      this.workspaceData().assessments || []
    )
  );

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
    return parseUnitIdAndFallbackLecture(rawId);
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
    this.clearWindowTransitionTimer();
    for (const sub of this.pdfCompleteSubs.values()) {
      sub.unsubscribe();
    }
    this.pdfCompleteSubs.clear();
  }

  private clearWindowTransitionTimer(): void {
    if (this.windowTransitionTimer !== null) {
      clearTimeout(this.windowTransitionTimer);
      this.windowTransitionTimer = null;
    }
  }

  private applyLiveTimeWindowStates(workspace: UnitWorkspaceData, nowMs: number): UnitWorkspaceData {
    if (!workspace.assessments?.length) return workspace;
    let changed = false;
    const nextAssessments = workspace.assessments.map((asm) => {
      if (!asm.studentAttemptStatus || (!asm.availableFrom && !asm.availableUntil)) return asm;
      const liveState = resolveExamTimeWindowState(asm.availableFrom, asm.availableUntil, nowMs);
      if (asm.studentAttemptStatus.timeWindowState === liveState) return asm;
      changed = true;
      return {
        ...asm,
        studentAttemptStatus: {
          ...asm.studentAttemptStatus,
          timeWindowState: liveState
        }
      };
    });
    return changed ? { ...workspace, assessments: nextAssessments } : workspace;
  }

  private scheduleNextWindowTransition(assessments: ReadonlyArray<UnitAssessmentItem>, nowMs: number): void {
    this.clearWindowTransitionTimer();
    const delayMs = computeNextWindowTransitionDelayMs(assessments, nowMs);
    if (delayMs === null) return;
    this.windowTransitionTimer = setTimeout(() => {
      this.windowTransitionTimer = null;
      const nextNowMs = getAuthoritativeNowMs(this.serverClockOffsetMs);
      const updated = this.applyLiveTimeWindowStates(this.workspaceData(), nextNowMs);
      this.workspaceData.set(updated);
      this.scheduleNextWindowTransition(updated.assessments, nextNowMs);
    }, delayMs);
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

    const fetcher$ = this.unitsService
      .getUnitCurriculumContents(targetUnitId)
      .pipe(map((res) => mapUnitWorkspacePayload(res as { success?: boolean; data?: Record<string, unknown> }, targetUnitId)));

    this.curriculumSub = this.swrCache.execute<UnitWorkspaceData>(cacheKey, fetcher$, {
      onData: (rawWorkspace, fromCache) => {
        if (!fromCache && rawWorkspace.serverNow) {
          const offset = computeServerClockOffsetMs(rawWorkspace.serverNow);
          if (offset !== null) {
            this.serverClockOffsetMs = offset;
          }
        }
        const nowMs = getAuthoritativeNowMs(this.serverClockOffsetMs);
        const workspace = this.applyLiveTimeWindowStates(rawWorkspace, nowMs);
        const previousSelectedId = this.selectedLectureId();
        const previousLocked = this.isLectureLocked();
        this.workspaceData.set(workspace);
        this.scheduleNextWindowTransition(workspace.assessments, nowMs);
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
            } else {
              // Sync selectedPdfFileId if SWR revalidation transitioned legacy Drive IDs to opaque PDF IDs
              const currentPdfId = this.selectedPdfFileId();
              const validPdfs = target.pdfMaterials || [];
              if (validPdfs.length > 0 && (!currentPdfId || !validPdfs.some((p) => p.fileId === currentPdfId || p.id === currentPdfId))) {
                this.selectedPdfFileId.set(validPdfs[0].fileId);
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

  hasVideoContent(lec: LessonLectureItem): boolean {
    return hasLessonVideoContent(lec);
  }

  hasPdfContent(lec: LessonLectureItem): boolean {
    return hasLessonPdfContent(lec);
  }

  selectLecture(lectureId: string, scrollIntoView: boolean = false): void {
    const targetLecture = this.workspaceData().lectures.find(l => l._id === lectureId);
    const lectureHasVideo = targetLecture ? hasLessonVideoContent(targetLecture) : false;
    const lectureHasPdf = targetLecture ? hasLessonPdfContent(targetLecture) : false;
    const isPdfOnly = !lectureHasVideo && lectureHasPdf;
    const shouldFetchPlayback = !(targetLecture && targetLecture.isAccessible === false) && !isPdfOnly;

    this.viewTransition.run(() => {
      this.selectedLectureId.set(lectureId);
      this.initialWatchedBitmap.set('');
      this.selectedPdfFileId.set(targetLecture?.pdfMaterials?.[0]?.fileId || targetLecture?.googleDrivePdfFileId || '');
      if (targetLecture && targetLecture.isAccessible === false) {
        this.isLectureLocked.set(true);
        this.isLoadingPlayback.set(false);
        this.playbackToken.set('');
        return;
      }
      this.isLectureLocked.set(false);
      if (isPdfOnly) {
        this.activeTab.set('pdf');
        this.isLoadingPlayback.set(false);
        this.playbackToken.set('');
      } else {
        this.activeTab.set('video');
        const immediateToken = targetLecture?.encryptedVideoId || '';
        this.playbackToken.set(immediateToken);
        this.isLoadingPlayback.set(shouldFetchPlayback && !immediateToken);
      }
    });

    this.playbackTokenSub?.unsubscribe();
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
      this.isLoadingPlayback.set(false);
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
    this.playbackTokenSub = this.lectureMediaService.getSecurePlayback(lectureId).subscribe({
      next: (res) => {
        if (this.selectedLectureId() !== lectureId) return;
        this.isLoadingPlayback.set(false);
        this.isLectureLocked.set(false);
        this.initialWatchedBitmap.set(typeof res?.data?.watchedChunksBitmap === 'string' ? res.data.watchedChunksBitmap : '');
        if (res?.data?.videoId) {
          this.playbackToken.set(res.data.videoId);
        } else if (res?.data?.sessionVideoToken) {
          this.playbackToken.set(res.data.sessionVideoToken);
        }
        if (Array.isArray(res?.data?.pdfMaterials) && res.data.pdfMaterials.length > 0) {
          const playbackPdfs = mapPlaybackPdfMaterials(res.data.pdfMaterials);
          if (playbackPdfs.length > 0 && !this.selectedPdfFileId()) {
            this.selectedPdfFileId.set(playbackPdfs[0].fileId);
          }
          if (playbackPdfs.length > 0) {
            this.workspaceData.update((data) => ({
              ...data,
              lectures: data.lectures.map((lec) =>
                lec._id === lectureId && (!lec.pdfMaterials || lec.pdfMaterials.length === 0)
                  ? { ...lec, hasPdf: true, googleDrivePdfFileId: playbackPdfs[0].fileId, pdfMaterials: playbackPdfs }
                  : lec
              )
            }));
          }
        }
      },
      error: (err) => {
        if (this.selectedLectureId() !== lectureId) return;
        this.isLoadingPlayback.set(false);
        this.playbackToken.set('');
        if (err?.status === 403) {
          const details = err?.error?.error?.details || err?.error?.details;
          if (details?.lockReason === 'QUIZ_REQUIRED') {
            this.workspaceData.update((data) => ({
              ...data,
              lectures: applyQuizLockToLectureList(data.lectures, lectureId, details.blockingAssessments)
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

  onPdfDocumentLoaded(lectureId: string): void {
    if (!lectureId || !this.authService.isStudent() || this.acknowledgedPdfLectureIds.has(lectureId)) {
      return;
    }
    this.acknowledgedPdfLectureIds.add(lectureId);
    const sub = this.lectureMediaService.acknowledgePdfOpen(lectureId).subscribe({
      next: (res) => {
        this.pdfCompleteSubs.delete(lectureId);
        if (res?.data?.completedPdfOnlyLecture || res?.data?.isCompleted) {
          this.workspaceData.update((data) => ({
            ...data,
            lectures: data.lectures.map((lec) =>
              lec._id === lectureId
                ? {
                    ...lec,
                    isCompleted: true,
                    watchPercentage: Math.max(lec.watchPercentage || 0, res.data?.watchPercentage ?? 100)
                  }
                : lec
            )
          }));
        }
      },
      error: () => {
        this.pdfCompleteSubs.delete(lectureId);
        this.acknowledgedPdfLectureIds.delete(lectureId);
      }
    });
    this.pdfCompleteSubs.set(lectureId, sub);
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
