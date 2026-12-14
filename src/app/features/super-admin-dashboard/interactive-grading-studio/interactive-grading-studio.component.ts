import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  inject,
  OnInit,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { AcademicTermCode, CurriculumCode, IGradeOption } from '@core/models';
import {
  GradingMistake,
  PendingEssayGrading,
  AllQuizSubmissionItem,
  QuizSubmissionStats,
  QuestionAnswerDetail,
  StudentQuizGroup
} from './interactive-grading-studio.models';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../shared/admin-curriculum-catalog.service';
import { AdminCurriculumFilterBarComponent } from '../shared/admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import { AdminPaginationComponent } from '../shared/admin-pagination/admin-pagination.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import {
  GradingSubmissionsService,
  buildSubmissionsUrl,
  mapRawSubmissions
} from './services/grading-submissions.service';
import {
  SubmissionFilterableItem,
  applyBulkDeleteStateUpdate,
  buildGradedEssayAnswersPayload,
  buildStudentQuizGroups,
  buildStudentQuizSummaryMap,
  matchesSubmissionCategoryFilter,
  recalculateSubmissionTotalsForApproval,
  resolveEssayDecisionPoints
} from './services/grading-submissions-aggregator.util';
import { SubmissionsFeedViewsComponent } from './submissions-feed-views/submissions-feed-views.component';
import {
  EssayGradeRequest,
  SubmissionAnswersInspectorModalComponent
} from './submission-answers-inspector-modal/submission-answers-inspector-modal.component';
import { CanvasEssayGradingModalComponent } from './canvas-essay-grading-modal/canvas-essay-grading-modal.component';
import { SubmissionsDeleteModalComponent } from './submissions-delete-modal/submissions-delete-modal.component';

// Re-export shared pure utilities for backwards compatibility with existing imports and specs
export {
  normalizeCurriculumCode,
  normalizeCountryCode,
  normalizeAcademicTermCode
} from '../shared/admin-curriculum-catalog.service';
export {
  normalizeTextAnswer as normalizeForMatch,
  isTextAnswerMatch as isTextAnswerEquivalent
} from '../shared/admin-math-answer.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Interactive Grading & Quiz Submissions Studio
 *
 * Orchestrates:
 * 1. All student quiz & exam submissions (auto-graded MCQ/Text + essay review).
 * 2. Detailed answers inspector modal + solution image lightbox.
 * 3. Legacy HTML5 Canvas image inspector modal for essay grading (Zoom, Pan, Rotate 90°).
 */
@Component({
  selector: 'app-interactive-grading-studio',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    AdminCurriculumFilterBarComponent,
    AdminPaginationComponent,
    AdminConfirmDialogComponent,
    SubmissionsFeedViewsComponent,
    SubmissionAnswersInspectorModalComponent,
    CanvasEssayGradingModalComponent,
    SubmissionsDeleteModalComponent
  ],
  templateUrl: './interactive-grading-studio.component.html',
  styleUrl: './interactive-grading-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InteractiveGradingStudioComponent implements OnInit {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly gradingApi = inject(GradingSubmissionsService);

  // Inputs & Outputs
  readonly pendingSubmissions = input.required<PendingEssayGrading[]>();
  readonly isLoading = input<boolean>(false);
  readonly gradingSubmitted = output<PendingEssayGrading>();
  readonly pendingQueueRefreshRequested = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  // Shared curriculum catalog tracks signal
  readonly allCurriculaTracks = this.catalog.curriculaTracks;

  // Submissions State
  readonly allSubmissions = signal<AllQuizSubmissionItem[]>([]);
  readonly submissionStats = signal<QuizSubmissionStats>({
    totalSubmissions: 0,
    pendingReviewCount: 0,
    publishedCount: 0,
    inProgressCount: 0,
    hiddenCount: 0
  });
  readonly isLoadingSubmissions = signal<boolean>(false);
  readonly activeStatusFilter = signal<'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS'>('ALL');
  readonly searchQuery = signal<string>('');
  readonly activeStudioTab = signal<'SUBMISSIONS' | 'CANVAS'>('SUBMISSIONS');

  // Bulk & Teacher Hide/Delete Submissions Management State
  readonly showHiddenSubmissions = signal<boolean>(false);
  readonly selectedSubmissionIds = signal<Set<string>>(new Set());
  readonly isDeleteSubmissionsModalOpen = signal<boolean>(false);
  readonly deleteTargetSubmissionIds = signal<string[]>([]);
  readonly deleteSubmissionMode = signal<'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'>('HIDE_FROM_TEACHER');
  readonly isDeletingSubmissions = signal<boolean>(false);
  readonly isRestoringSubmissions = signal<boolean>(false);

  // Pagination & Grouping State (15 items per page with in-memory caching)
  readonly pageSize = 15;
  readonly currentPage = signal<number>(1);
  readonly viewGroupingMode = signal<'BY_STUDENT' | 'BY_SUBMISSION'>('BY_STUDENT');
  readonly expandedStudentKeys = signal<Set<string>>(new Set<string>());
  readonly isSubmittingCanvasGrade = signal<boolean>(false);

  // Answers Inspector, Approval & Lightbox Modal State
  readonly isAnswersModalOpen = signal<boolean>(false);
  readonly selectedSubmissionForReview = signal<AllQuizSubmissionItem | null>(null);
  readonly isApprovingId = signal<string | null>(null);
  readonly isSavingTeacherNote = signal<boolean>(false);
  readonly pendingApprovalSubmission = signal<AllQuizSubmissionItem | null>(null);
  readonly editingFinalScoreSubmission = signal<AllQuizSubmissionItem | null>(null);
  readonly editedFinalScoreInput = signal<number>(0);
  readonly isSavingFinalScore = signal<boolean>(false);
  readonly previewImageUrl = signal<string | null>(null);
  readonly previewImageZoom = signal<number>(1);
  readonly previewImageRotation = signal<number>(0);

  // Legacy Canvas Inspector State
  readonly isGradingModalOpen = signal<boolean>(false);
  readonly currentGradingItem = signal<PendingEssayGrading | null>(null);
  readonly canvasZoom = signal<number>(1);
  readonly canvasRotation = signal<number>(0);
  readonly panX = signal<number>(0);
  readonly panY = signal<number>(0);
  private isDragging = false;
  private startX = 0;
  private startY = 0;
  private isServerFiltered = false;

  // 5-Level Academic Categorization State
  readonly selectedCurriculum = signal<'ALL' | CurriculumCode>('ALL');
  readonly selectedGulfCountry = signal<'ALL' | AdminGulfCountryCode>('ALL');
  readonly selectedIntlDivision = signal<'ALL' | AdminIntlDivisionCode>('ALL');
  readonly selectedGrade = signal<string>('ALL');
  readonly selectedTerm = signal<'ALL' | AcademicTermCode>('ALL');

  readonly currentCurriculumHasTerms = computed<boolean>(() =>
    this.catalog.curriculumHasTerms(this.selectedCurriculum())
  );

  readonly hasActiveCategoryFilter = computed<boolean>(
    () =>
      this.selectedCurriculum() !== 'ALL' ||
      this.selectedGulfCountry() !== 'ALL' ||
      this.selectedIntlDivision() !== 'ALL' ||
      this.selectedGrade() !== 'ALL' ||
      this.selectedTerm() !== 'ALL'
  );

  readonly gradeOptions = computed<IGradeOption[]>(() => {
    const curr = this.selectedCurriculum();
    if (curr === 'ALL') return [];
    return this.catalog.resolveGradesForCurriculum(
      curr,
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    );
  });

  selectCurriculum(curr: 'ALL' | CurriculumCode): void {
    this.selectedCurriculum.set(curr);
    this.selectedGulfCountry.set('ALL');
    this.selectedIntlDivision.set('ALL');
    this.selectedGrade.set('ALL');
    this.selectedTerm.set('ALL');
    this.currentPage.set(1);
    this.maybeFetchFilteredFromServer();
  }

  selectGulfCountry(country: 'ALL' | AdminGulfCountryCode): void {
    this.selectedGulfCountry.set(country);
    const scopedGrades = this.gradeOptions();
    if (this.selectedGrade() !== 'ALL' && !scopedGrades.some((g) => g.code === this.selectedGrade())) {
      this.selectedGrade.set('ALL');
    }
    this.currentPage.set(1);
    this.maybeFetchFilteredFromServer();
  }

  selectIntlDivision(div: 'ALL' | AdminIntlDivisionCode): void {
    this.selectedIntlDivision.set(div);
    this.selectedGrade.set('ALL');
    this.currentPage.set(1);
    this.maybeFetchFilteredFromServer();
  }

  selectGrade(gradeCode: string): void {
    this.selectedGrade.set(gradeCode || 'ALL');
    this.currentPage.set(1);
    this.maybeFetchFilteredFromServer();
  }

  selectTerm(term: 'ALL' | AcademicTermCode): void {
    this.selectedTerm.set(term);
    this.currentPage.set(1);
    this.maybeFetchFilteredFromServer();
  }

  resetCategoryFilters(): void {
    this.selectedCurriculum.set('ALL');
    this.selectedGulfCountry.set('ALL');
    this.selectedIntlDivision.set('ALL');
    this.selectedGrade.set('ALL');
    this.selectedTerm.set('ALL');
    this.currentPage.set(1);
    if (this.isServerFiltered) {
      this.isServerFiltered = false;
      this.fetchAllSubmissions(true);
    }
  }

  matchesCategoryFilters(item: SubmissionFilterableItem): boolean {
    return matchesSubmissionCategoryFilter(item, {
      selectedCurriculum: this.selectedCurriculum(),
      selectedGulfCountry: this.selectedGulfCountry(),
      selectedIntlDivision: this.selectedIntlDivision(),
      selectedGrade: this.selectedGrade(),
      selectedTerm: this.selectedTerm(),
      currentCurriculumHasTerms: this.currentCurriculumHasTerms(),
      tracks: this.allCurriculaTracks(),
      detectIntlDivision: (code) => this.catalog.detectIntlDivisionForGrade(code)
    });
  }

  readonly categoryFilteredSubmissions = computed(() =>
    this.allSubmissions().filter((s) => this.matchesCategoryFilters(s))
  );

  readonly displayedStats = computed<QuizSubmissionStats>(() => {
    if (!this.hasActiveCategoryFilter()) {
      const serverStats = this.submissionStats();
      if (serverStats.totalSubmissions > 0 || this.allSubmissions().length === 0) {
        return serverStats;
      }
    }
    const list = this.categoryFilteredSubmissions();
    return {
      totalSubmissions: list.length,
      pendingReviewCount: list.filter((s) => s.status === 'PENDING').length,
      publishedCount: list.filter((s) => s.status === 'PUBLISHED').length,
      inProgressCount: list.filter((s) => s.status === 'IN_PROGRESS').length,
      hiddenCount: this.submissionStats().hiddenCount ?? 0
    };
  });

  readonly filteredPendingSubmissions = computed(() =>
    this.pendingSubmissions().filter((p) => this.matchesCategoryFilters(p))
  );

  readonly filteredSubmissions = computed(() => {
    let list = this.categoryFilteredSubmissions();
    const status = this.activeStatusFilter();
    if (status !== 'ALL') {
      list = list.filter((s) => s.status === status);
    }
    const q = this.searchQuery().trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.studentName.toLowerCase().includes(q) ||
          s.haCode.toLowerCase().includes(q) ||
          s.assessmentTitle.toLowerCase().includes(q)
      );
    }
    return list;
  });

  readonly visibleSubmissionIds = computed(() => this.filteredSubmissions().map((s) => s.id));

  readonly isAllVisibleSubmissionsSelected = computed(() => {
    const ids = this.visibleSubmissionIds();
    const selected = this.selectedSubmissionIds();
    return ids.length > 0 && ids.every((id) => selected.has(id));
  });

  readonly selectedVisibleSubmissionsCount = computed(() => {
    const selected = this.selectedSubmissionIds();
    return this.visibleSubmissionIds().filter((id) => selected.has(id)).length;
  });

  readonly selectedHiddenSubmissionsIds = computed(() => {
    const selected = this.selectedSubmissionIds();
    return this.filteredSubmissions()
      .filter((s) => selected.has(s.id) && !!s.hiddenFromTeacher)
      .map((s) => s.id);
  });

  readonly hiddenSubmissionsCount = computed(() =>
    Math.max(
      this.submissionStats().hiddenCount ?? 0,
      this.allSubmissions().filter((s) => !!s.hiddenFromTeacher).length
    )
  );

  readonly studentQuizSummaryMap = computed(() =>
    buildStudentQuizSummaryMap(this.categoryFilteredSubmissions())
  );

  getStudentPendingQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.studentQuizSummaryMap().get(studentId || haCode || studentName || '')?.pending ?? 0;
  }

  getStudentInProgressQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.studentQuizSummaryMap().get(studentId || haCode || studentName || '')?.inProgress ?? 0;
  }

  getStudentPublishedQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.studentQuizSummaryMap().get(studentId || haCode || studentName || '')?.published ?? 0;
  }

  getStudentTotalQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.studentQuizSummaryMap().get(studentId || haCode || studentName || '')?.total ?? 0;
  }

  getStudentSummary(studentId?: string, haCode?: string, studentName?: string) {
    return this.studentQuizSummaryMap().get(studentId || haCode || studentName || '');
  }

  readonly activeStudentSummary = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return null;
    const filtered = this.filteredSubmissions();
    if (filtered.length === 0) return null;
    const first = filtered[0];
    const allSameStudent = filtered.every(
      (s) =>
        (s.studentId && s.studentId === first.studentId) ||
        (s.haCode && s.haCode === first.haCode) ||
        s.studentName.toLowerCase() === first.studentName.toLowerCase()
    );
    return allSameStudent
      ? this.getStudentSummary(first.studentId, first.haCode, first.studentName) || null
      : null;
  });

  readonly studentGroups = computed<StudentQuizGroup[]>(() =>
    buildStudentQuizGroups(
      this.categoryFilteredSubmissions(),
      this.searchQuery(),
      this.activeStatusFilter()
    )
  );

  isStudentExpanded(key: string): boolean {
    return this.searchQuery().trim() ? true : this.expandedStudentKeys().has(key);
  }

  toggleStudentExpanded(key: string): void {
    this.expandedStudentKeys.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  viewStudentGroup(studentName: string): void {
    this.setSearchQuery(studentName);
    this.viewGroupingMode.set('BY_STUDENT');
  }

  // Thin wrapper preserved for spec compatibility (Section 6.1 #9)
  filterByStudent(studentName: string): void {
    this.viewStudentGroup(studentName);
  }

  clearStudentFilter(): void {
    this.setSearchQuery('');
  }

  readonly totalItems = computed(() => this.filteredSubmissions().length);
  readonly totalPages = computed(() => Math.ceil(this.totalItems() / this.pageSize) || 1);
  readonly paginatedSubmissions = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredSubmissions().slice(start, start + this.pageSize);
  });

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  setStatusFilter(status: 'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS'): void {
    this.activeStatusFilter.set(status);
    this.currentPage.set(1);
  }

  setSearchQuery(q: string): void {
    this.searchQuery.set(q);
    this.currentPage.set(1);
  }

  ngOnInit(): void {
    const cachedSubmissions = this.swrCache.get<AllQuizSubmissionItem[]>('admin_all_submissions');
    const cachedStats = this.swrCache.get<QuizSubmissionStats>('admin_submission_stats');
    if (cachedSubmissions && cachedSubmissions.length > 0) {
      this.allSubmissions.set(cachedSubmissions);
      if (cachedStats) this.submissionStats.set(cachedStats);
      this.isLoadingSubmissions.set(false);
    }
    this.catalog.loadTracksMetadata().subscribe();
    this.fetchAllSubmissions();
  }

  private maybeFetchFilteredFromServer(): void {
    const serverTotal = this.submissionStats().totalSubmissions;
    const loadedCount = this.allSubmissions().length;
    if (this.hasActiveCategoryFilter() && serverTotal > loadedCount) {
      this.isServerFiltered = true;
      this.fetchAllSubmissions(true, true);
    } else if (!this.hasActiveCategoryFilter() && this.isServerFiltered) {
      this.isServerFiltered = false;
      this.fetchAllSubmissions(true, false);
    }
  }

  fetchAllSubmissions(forceRefresh = false, useActiveCategoryParams = false): void {
    const includeHidden = this.showHiddenSubmissions();
    const memoryCache = this.gradingApi.getMemoryCache();

    if (!forceRefresh && !useActiveCategoryParams && !includeHidden && memoryCache) {
      this.allSubmissions.set(memoryCache.submissions);
      this.submissionStats.set(memoryCache.stats);
      this.isLoadingSubmissions.set(false);
      if (this.gradingApi.isMemoryCacheFresh()) return;
    }

    if (!memoryCache || useActiveCategoryParams || includeHidden) {
      this.isLoadingSubmissions.set(true);
    }

    const url = buildSubmissionsUrl({
      useActiveCategoryParams,
      hasActiveCategoryFilter: this.hasActiveCategoryFilter(),
      selectedCurriculum: this.selectedCurriculum(),
      selectedGulfCountry: this.selectedGulfCountry(),
      selectedIntlDivision: this.selectedIntlDivision(),
      selectedGrade: this.selectedGrade(),
      currentCurriculumHasTerms: this.currentCurriculumHasTerms(),
      selectedTerm: this.selectedTerm(),
      includeHidden
    });

    this.gradingApi.fetchSubmissions(url).subscribe({
      next: (res) => {
        const rawList: any[] = res?.data?.submissions || [];
        const stats = res?.data?.stats;
        if (stats && !useActiveCategoryParams) {
          this.submissionStats.set(stats);
        }

        const mapped = mapRawSubmissions(rawList);
        this.allSubmissions.set(mapped);
        if (!useActiveCategoryParams && !includeHidden) {
          this.swrCache.set('admin_all_submissions', mapped);
          this.swrCache.set('admin_submission_stats', this.submissionStats());
          this.gradingApi.setMemoryCache(mapped, this.submissionStats());
        }
        this.isLoadingSubmissions.set(false);
      },
      error: () => {
        this.isLoadingSubmissions.set(false);
      }
    });
  }

  openAnswersInspector(sub: AllQuizSubmissionItem): void {
    this.selectedSubmissionForReview.set(sub);
    this.isAnswersModalOpen.set(true);
  }

  closeAnswersInspector(): void {
    this.isAnswersModalOpen.set(false);
    this.selectedSubmissionForReview.set(null);
  }

  onEssayGradeRequested(req: EssayGradeRequest): void {
    this.gradeEssayQuestionInModal(req.submission, req.question, req.decision, req.customScore);
  }

  gradeEssayQuestionInModal(
    sub: AllQuizSubmissionItem,
    q: QuestionAnswerDetail,
    decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM',
    customScore?: number
  ): void {
    if (sub.status === 'IN_PROGRESS') {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'لا يمكن تصحيح محاولة ما زالت قيد الحل ولم يسلّمها الطالب بعد.'
          : 'Cannot grade an attempt that is still in progress.',
        type: 'warning'
      });
      return;
    }

    const prevDecision = q.gradingDecision;
    const prevPoints = q.pointsEarned;
    const prevPending = q.isPendingManualGrading;
    const prevIsCorrect = q.isCorrect;
    const prevEssayManualScore = sub.essayManualScore;
    const prevFinalTotalScore = sub.finalTotalScore;
    const prevIsFinalScoreOverridden = sub.isFinalScoreOverridden;
    const prevScorePercentage = sub.scorePercentage;
    const prevStatus = sub.status;
    const pointsAwarded = resolveEssayDecisionPoints(q, decision, customScore);

    // Avoid duplicate requests when blur (change) and clicking the Set button fire with the exact same score
    if (!q.isPendingManualGrading && q.gradingDecision === decision && q.pointsEarned === pointsAwarded) {
      return;
    }

    q.gradingDecision = decision;
    q.pointsEarned = pointsAwarded;
    q.isPendingManualGrading = false;
    q.isCorrect = pointsAwarded > 0;

    const autoScore = sub.answers
      .filter((a) => a.questionType !== 'ESSAY_PHOTO')
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);
    const totalEssayScore = sub.answers
      .filter((a) => a.questionType === 'ESSAY_PHOTO' && !a.isPendingManualGrading)
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);

    const newFinalScore = Math.round((autoScore + totalEssayScore) * 100) / 100;
    sub.essayManualScore = Math.round(totalEssayScore * 100) / 100;
    sub.finalTotalScore = newFinalScore;
    sub.isFinalScoreOverridden = false;
    sub.scorePercentage = sub.totalPoints > 0 ? Math.round((newFinalScore / sub.totalPoints) * 100) : 0;

    // Never auto-publish while grading essay questions — the teacher explicitly clicks "Approve Result" when done.
    this.selectedSubmissionForReview.set({ ...sub });

    const payload = {
      essay_manual_score: sub.essayManualScore,
      essay_answers: buildGradedEssayAnswersPayload(sub.answers),
      teacher_feedback_notes: sub.teacherFeedbackNotes || '',
      custom_mistake_cases: [],
      publish: false
    };

    this.gradingApi.gradeSubmission(sub.id, payload).subscribe({
      next: () => {
        const decisionLabel =
          decision === 'FULL'
            ? this.langService.isArabic() ? 'درجة كاملة' : 'Full Points'
            : decision === 'HALF'
              ? this.langService.isArabic() ? 'نصف درجة' : 'Half Points'
              : decision === 'ZERO'
                ? this.langService.isArabic() ? 'صفر / إجابة غير صحيحة' : 'Zero Points'
                : this.langService.isArabic() ? `درجة مخصصة (${pointsAwarded})` : `Custom (${pointsAwarded})`;

        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم رصد التقييم: ${decisionLabel} (${pointsAwarded} من ${q.points}). الدرجة الكلية: ${sub.finalTotalScore} / ${sub.totalPoints}`
            : `Essay graded: ${decisionLabel} (${pointsAwarded}/${q.points}). Total: ${sub.finalTotalScore}/${sub.totalPoints}`,
          type: 'success'
        });

        this.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...sub } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.allSubmissions());
        this.pendingQueueRefreshRequested.emit();
      },
      error: () => {
        q.gradingDecision = prevDecision;
        q.pointsEarned = prevPoints;
        q.isPendingManualGrading = prevPending;
        q.isCorrect = prevIsCorrect;
        sub.essayManualScore = prevEssayManualScore;
        sub.finalTotalScore = prevFinalTotalScore;
        sub.isFinalScoreOverridden = prevIsFinalScoreOverridden;
        sub.scorePercentage = prevScorePercentage;
        sub.status = prevStatus;
        this.selectedSubmissionForReview.set({ ...sub });
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? 'تعذر حفظ تصحيح السؤال. يرجى إعادة المحاولة.'
            : 'Failed to persist grade decision. Please retry.',
          type: 'error'
        });
      }
    });
  }

  // Solution Image Lightbox Preview
  openImagePreview(url: string): void {
    this.previewImageUrl.set(url);
    this.previewImageZoom.set(1);
    this.previewImageRotation.set(0);
  }

  closeImagePreview(): void {
    this.previewImageUrl.set(null);
  }

  zoomInPreview(): void {
    this.previewImageZoom.update((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100));
  }

  zoomOutPreview(): void {
    this.previewImageZoom.update((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
  }

  rotatePreview(): void {
    this.previewImageRotation.update((r) => (r + 90) % 360);
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (this.previewImageUrl()) {
      this.closeImagePreview();
    }
  }

  // Direct Teacher Approval
  confirmAndApproveSubmission(sub: AllQuizSubmissionItem): void {
    if (sub.status === 'PUBLISHED' || sub.status === 'IN_PROGRESS') return;
    recalculateSubmissionTotalsForApproval(sub);
    this.pendingApprovalSubmission.set(sub);
  }

  cancelApprovalConfirmation(): void {
    this.pendingApprovalSubmission.set(null);
  }

  proceedWithApproval(): void {
    const sub = this.pendingApprovalSubmission();
    if (!sub) return;
    this.approveSubmissionDirectly(sub);
  }

  approveSubmissionDirectly(sub: AllQuizSubmissionItem): void {
    if (sub.status === 'PUBLISHED') {
      this.pendingApprovalSubmission.set(null);
      return;
    }
    if (this.isApprovingId() === sub.id) return;
    this.isApprovingId.set(sub.id);
    this.gradingApi.approveSubmission(sub.id).subscribe({
      next: () => {
        this.isApprovingId.set(null);
        this.pendingApprovalSubmission.set(null);
        sub.status = 'PUBLISHED';
        if (this.selectedSubmissionForReview()?.id === sub.id) {
          this.selectedSubmissionForReview.set({ ...sub, status: 'PUBLISHED' });
        }
        this.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...sub, status: 'PUBLISHED' } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.allSubmissions());
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم اعتماد ونشر نتيجة ${sub.studentName} بنجاح`
            : `Result for ${sub.studentName} successfully approved & published`,
          type: 'success'
        });
        this.pendingQueueRefreshRequested.emit();
        this.fetchAllSubmissions(true);
      },
      error: (err) => {
        this.isApprovingId.set(null);
        this.pendingApprovalSubmission.set(null);
        this.toastTriggered.emit({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر اعتماد النتيجة. أعد المحاولة.' : 'Failed to approve result.'),
          type: 'error'
        });
      }
    });
  }

  // Post-Approval Final Score Edit Modal (strictly available after approval / PUBLISHED only)
  openEditFinalScoreModal(sub: AllQuizSubmissionItem): void {
    if (!sub || sub.status !== 'PUBLISHED') return;
    this.editingFinalScoreSubmission.set(sub);
    this.editedFinalScoreInput.set(sub.finalTotalScore);
  }

  closeEditFinalScoreModal(): void {
    if (this.isSavingFinalScore()) return;
    this.editingFinalScoreSubmission.set(null);
  }

  updateEditedFinalScoreInput(rawValue: string | number): void {
    const parsed = Number(rawValue);
    this.editedFinalScoreInput.set(Number.isFinite(parsed) ? parsed : 0);
  }

  getEditedFinalScorePercentage(sub: AllQuizSubmissionItem): number {
    const score = this.editedFinalScoreInput();
    if (!Number.isFinite(score) || sub.totalPoints <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((score / sub.totalPoints) * 100)));
  }

  saveEditedFinalScore(): void {
    const sub = this.editingFinalScoreSubmission();
    if (!sub || sub.status !== 'PUBLISHED' || this.isSavingFinalScore()) return;

    const rawScore = Number(this.editedFinalScoreInput());
    if (!Number.isFinite(rawScore) || rawScore < 0 || (sub.totalPoints > 0 && rawScore > sub.totalPoints)) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? `الدرجة النهائية يجب أن تكون بين 0 و ${sub.totalPoints}`
          : `Final score must be between 0 and ${sub.totalPoints}`,
        type: 'error'
      });
      return;
    }

    const normalizedScore = Math.round(rawScore * 100) / 100;
    this.isSavingFinalScore.set(true);

    this.gradingApi.updateFinalScore(sub.id, normalizedScore).subscribe({
      next: () => {
        this.isSavingFinalScore.set(false);
        const newPercentage =
          sub.totalPoints > 0 ? Math.round((normalizedScore / sub.totalPoints) * 100) : 0;

        sub.finalTotalScore = normalizedScore;
        sub.scorePercentage = newPercentage;
        sub.isFinalScoreOverridden = true;

        if (this.selectedSubmissionForReview()?.id === sub.id) {
          this.selectedSubmissionForReview.set({
            ...sub,
            finalTotalScore: normalizedScore,
            scorePercentage: newPercentage,
            isFinalScoreOverridden: true
          });
        }

        this.allSubmissions.update((list) =>
          list.map((item) =>
            item.id === sub.id
              ? {
                  ...item,
                  finalTotalScore: normalizedScore,
                  scorePercentage: newPercentage,
                  isFinalScoreOverridden: true
                }
              : item
          )
        );
        this.gradingApi.updateCachedSubmissions(this.allSubmissions());
        this.editingFinalScoreSubmission.set(null);

        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم تعديل الدرجة النهائية لـ ${sub.studentName} إلى ${normalizedScore} / ${sub.totalPoints}`
            : `Final score for ${sub.studentName} updated to ${normalizedScore} / ${sub.totalPoints}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSavingFinalScore.set(false);
        this.toastTriggered.emit({
          text:
            err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic()
              ? 'تعذر تعديل الدرجة النهائية. أعد المحاولة.'
              : 'Failed to update final score. Please retry.'),
          type: 'error'
        });
      }
    });
  }

  updateSelectedTeacherNote(note: string): void {
    const sub = this.selectedSubmissionForReview();
    if (sub) sub.teacherFeedbackNotes = note;
  }

  saveTeacherNoteInModal(sub: AllQuizSubmissionItem): void {
    if (!sub || this.isSavingTeacherNote()) return;
    this.isSavingTeacherNote.set(true);

    const updatedNote = (sub.teacherFeedbackNotes || '').trim();
    const payload = {
      essay_manual_score: sub.essayManualScore || 0,
      essay_answers: buildGradedEssayAnswersPayload(sub.answers),
      teacher_feedback_notes: updatedNote,
      custom_mistake_cases: [],
      publish: false,
      preserve_final_score: Boolean(sub.isFinalScoreOverridden)
    };

    this.gradingApi.gradeSubmission(sub.id, payload).subscribe({
      next: () => {
        this.isSavingTeacherNote.set(false);
        sub.teacherFeedbackNotes = updatedNote;
        this.selectedSubmissionForReview.set({ ...sub });
        this.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...item, teacherFeedbackNotes: updatedNote } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.allSubmissions());
        this.pendingQueueRefreshRequested.emit();
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? 'تم حفظ ملاحظة المعلمة بنجاح'
            : 'Teacher feedback note saved successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isSavingTeacherNote.set(false);
        this.toastTriggered.emit({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ الملاحظة. أعد المحاولة.' : 'Failed to save teacher note.'),
          type: 'error'
        });
      }
    });
  }

  // Legacy Interactive Canvas Essay Grading Modal
  openGrading(item: PendingEssayGrading): void {
    this.currentGradingItem.set(JSON.parse(JSON.stringify(item)));
    this.resetCanvasView();
    this.isGradingModalOpen.set(true);
  }

  zoomIn(): void {
    this.canvasZoom.update((z) => Math.min(2.5, +(z + 0.25).toFixed(2)));
  }

  zoomOut(): void {
    this.canvasZoom.update((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
  }

  rotateCanvas(): void {
    this.canvasRotation.update((r) => (r + 90) % 360);
  }

  resetCanvasView(): void {
    this.canvasZoom.set(1);
    this.canvasRotation.set(0);
    this.panX.set(0);
    this.panY.set(0);
  }

  onMouseDown(event: MouseEvent): void {
    this.isDragging = true;
    this.startX = event.clientX - this.panX();
    this.startY = event.clientY - this.panY();
  }

  onMouseMove(event: MouseEvent): void {
    if (!this.isDragging) return;
    this.panX.set(event.clientX - this.startX);
    this.panY.set(event.clientY - this.startY);
  }

  onMouseUp(): void {
    this.isDragging = false;
  }

  private mistakeSeq = 0;

  addMistakeCase(): void {
    const item = this.currentGradingItem();
    if (!item) return;
    const newMistake: GradingMistake = {
      id: `mistake_${Date.now()}_${++this.mistakeSeq}`,
      questionOrder: item.questionNumber || 1,
      questionPromptText: item.questionText || '',
      errorNote: '',
      youtubeSolutionUrl: ''
    };
    this.currentGradingItem.set({
      ...item,
      mistakes: [...item.mistakes, newMistake]
    });
  }

  removeMistakeCase(index: number): void {
    const item = this.currentGradingItem();
    if (!item) return;
    this.currentGradingItem.set({
      ...item,
      mistakes: item.mistakes.filter((_, idx) => idx !== index)
    });
  }

  publishFinalGrade(): void {
    const item = this.currentGradingItem();
    if (!item || this.isSubmittingCanvasGrade()) return;

    if (item.awardedScore < 0 || item.awardedScore > item.maxScore) {
      this.toastTriggered.emit({
        text: `الدرجة يجب أن تكون بين 0 و ${item.maxScore}`,
        type: 'error'
      });
      return;
    }

    this.isSubmittingCanvasGrade.set(true);
    const payload = {
      essay_manual_score: item.awardedScore,
      teacher_feedback_notes: item.generalTeacherNote,
      custom_mistake_cases: item.mistakes.map((m) => ({
        question_order: m.questionOrder,
        question_prompt_text: m.questionPromptText,
        error_note: m.errorNote,
        youtube_solution_url: m.youtubeSolutionUrl || null
      })),
      publish: true
    };

    this.gradingApi.gradeSubmission(item.id, payload).subscribe({
      next: () => {
        this.isSubmittingCanvasGrade.set(false);
        this.gradingSubmitted.emit({ ...item, status: 'PUBLISHED' });
        this.isGradingModalOpen.set(false);
        this.fetchAllSubmissions(true);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم اعتماد نتيجة ${item.studentName}`
            : `Grade approved for ${item.studentName}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmittingCanvasGrade.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر حفظ نتيجة التصحيح. يرجى المحاولة مرة أخرى.'
            : 'Failed to save grading result. Please try again.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  // Teacher Submission Bulk/Single Deletion, Hide-Only & Restore Controls
  toggleShowHiddenSubmissions(): void {
    this.showHiddenSubmissions.update((v) => !v);
    this.selectedSubmissionIds.set(new Set());
    this.currentPage.set(1);
    this.fetchAllSubmissions(true, this.hasActiveCategoryFilter());
  }

  toggleSelectAllSubmissions(): void {
    const visibleIds = this.visibleSubmissionIds();
    if (visibleIds.length === 0) return;
    const next = new Set(this.selectedSubmissionIds());
    const unselectAll = this.isAllVisibleSubmissionsSelected();
    for (const id of visibleIds) {
      if (unselectAll) next.delete(id);
      else next.add(id);
    }
    this.selectedSubmissionIds.set(next);
  }

  toggleSubmissionSelection(submissionId: string): void {
    const next = new Set(this.selectedSubmissionIds());
    if (next.has(submissionId)) next.delete(submissionId);
    else next.add(submissionId);
    this.selectedSubmissionIds.set(next);
  }

  isStudentGroupSelected(group: StudentQuizGroup): boolean {
    if (!group.quizzes || group.quizzes.length === 0) return false;
    const selected = this.selectedSubmissionIds();
    return group.quizzes.every((q) => selected.has(q.id));
  }

  toggleStudentGroupSelection(group: StudentQuizGroup): void {
    if (!group.quizzes || group.quizzes.length === 0) return;
    const allSelected = this.isStudentGroupSelected(group);
    const next = new Set(this.selectedSubmissionIds());
    for (const q of group.quizzes) {
      if (allSelected) next.delete(q.id);
      else next.add(q.id);
    }
    this.selectedSubmissionIds.set(next);
  }

  openDeleteSubmissionsModal(submissionIds: string[]): void {
    const uniqueIds = Array.from(new Set(submissionIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    this.deleteTargetSubmissionIds.set(uniqueIds);
    this.deleteSubmissionMode.set('HIDE_FROM_TEACHER');
    this.isDeleteSubmissionsModalOpen.set(true);
  }

  openBulkDeleteSelected(): void {
    const selected = this.selectedSubmissionIds();
    this.openDeleteSubmissionsModal(this.visibleSubmissionIds().filter((id) => selected.has(id)));
  }

  closeDeleteSubmissionsModal(): void {
    if (this.isDeletingSubmissions()) return;
    this.isDeleteSubmissionsModalOpen.set(false);
    this.deleteTargetSubmissionIds.set([]);
  }

  confirmDeleteOrHideSubmissions(): void {
    const ids = this.deleteTargetSubmissionIds();
    const mode = this.deleteSubmissionMode();
    if (ids.length === 0 || this.isDeletingSubmissions()) return;

    this.isDeletingSubmissions.set(true);
    this.gradingApi.bulkDeleteSubmissions(ids, mode).subscribe({
      next: (res) => {
        this.isDeletingSubmissions.set(false);
        const affectedIds = new Set(res?.data?.submissionIds || ids);
        const affectedCount = res?.data?.affectedCount ?? affectedIds.size;

        this.gradingApi.clearMemoryCache();
        this.swrCache.remove('admin_all_submissions');
        this.swrCache.remove('admin_submission_stats');

        const { nextList, nextStats } = applyBulkDeleteStateUpdate(
          this.allSubmissions(),
          this.submissionStats(),
          affectedIds,
          affectedCount,
          mode,
          this.showHiddenSubmissions()
        );
        this.allSubmissions.set(nextList);
        this.submissionStats.set(nextStats);

        const nextSel = new Set(this.selectedSubmissionIds());
        for (const id of affectedIds) nextSel.delete(id);
        this.selectedSubmissionIds.set(nextSel);

        this.isDeleteSubmissionsModalOpen.set(false);
        this.deleteTargetSubmissionIds.set([]);

        this.toastTriggered.emit({
          text:
            mode === 'HIDE_FROM_TEACHER'
              ? this.langService.isArabic()
                ? `تم إخفاء ${affectedCount} تسليم من لوحة المعلمة مع بقاء مراجعة الطالب`
                : `Hidden ${affectedCount} submission(s) from teacher view (kept for student review)`
              : this.langService.isArabic()
                ? `تم حذف ${affectedCount} تسليم نهائياً من قاعدة البيانات`
                : `Permanently deleted ${affectedCount} submission(s)`,
          type: mode === 'HIDE_FROM_TEACHER' ? 'success' : 'warning'
        });
      },
      error: (err) => {
        this.isDeletingSubmissions.set(false);
        const errMsg = err?.error?.error?.message || err?.error?.message || 'تعذر تنفيذ عملية الحذف.';
        this.toastTriggered.emit({ text: errMsg, type: 'error' });
      }
    });
  }

  restoreHiddenSubmissions(submissionIds: string[]): void {
    const ids = Array.from(new Set(submissionIds.filter(Boolean)));
    if (ids.length === 0 || this.isRestoringSubmissions()) return;

    this.isRestoringSubmissions.set(true);
    this.gradingApi.restoreHiddenSubmissions(ids).subscribe({
      next: (res) => {
        this.isRestoringSubmissions.set(false);
        const restoredIds = new Set(res?.data?.submissionIds || ids);
        const restoredCount = res?.data?.restoredCount ?? restoredIds.size;

        this.gradingApi.clearMemoryCache();
        this.swrCache.remove('admin_all_submissions');
        this.swrCache.remove('admin_submission_stats');

        this.allSubmissions.update((list) =>
          list.map((s) => (restoredIds.has(s.id) ? { ...s, hiddenFromTeacher: false } : s))
        );
        this.submissionStats.update((prev) => ({
          ...prev,
          totalSubmissions: prev.totalSubmissions + restoredCount,
          hiddenCount: Math.max(0, (prev.hiddenCount ?? 0) - restoredCount)
        }));

        const nextSel = new Set(this.selectedSubmissionIds());
        for (const id of restoredIds) nextSel.delete(id);
        this.selectedSubmissionIds.set(nextSel);

        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تمت استعادة ${restoredCount} تسليم إلى لوحة المعلمة`
            : `Restored ${restoredCount} submission(s) to teacher view`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isRestoringSubmissions.set(false);
        const errMsg = err?.error?.error?.message || err?.error?.message || 'تعذر استعادة التسليمات.';
        this.toastTriggered.emit({ text: errMsg, type: 'error' });
      }
    });
  }
}
