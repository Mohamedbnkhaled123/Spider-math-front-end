import { Injectable, computed, inject, signal } from '@angular/core';
import { AcademicTermCode, CurriculumCode, IGradeOption } from '@core/models';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import {
  AllQuizSubmissionItem,
  QuizSubmissionStats,
  StudentQuizGroup
} from '../interactive-grading-studio.models';
import {
  GradingSubmissionsService,
  buildSubmissionsUrl,
  mapRawSubmissions
} from './grading-submissions.service';
import {
  SubmissionFilterableItem,
  applyBulkDeleteStateUpdate,
  buildStudentQuizGroups,
  buildStudentQuizSummaryMap,
  matchesSubmissionCategoryFilter
} from './grading-submissions-aggregator.util';

export interface GradingToastPayload {
  text: string;
  type: 'success' | 'warning' | 'error';
}

@Injectable()
export class GradingSubmissionsStore {
  private readonly langService = inject(LangService);
  private readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly gradingApi = inject(GradingSubmissionsService);

  private toastEmitter: (toast: GradingToastPayload) => void = () => {};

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

  // Bulk & Teacher Hide/Delete Submissions Management State
  readonly showHiddenSubmissions = signal<boolean>(false);
  readonly selectedSubmissionIds = signal<Set<string>>(new Set());
  readonly isDeleteSubmissionsModalOpen = signal<boolean>(false);
  readonly deleteTargetSubmissionIds = signal<string[]>([]);
  readonly deleteSubmissionMode = signal<'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'>('HIDE_FROM_TEACHER');
  readonly isDeletingSubmissions = signal<boolean>(false);
  readonly isRestoringSubmissions = signal<boolean>(false);

  // Pagination & Grouping State
  readonly pageSize = 15;
  readonly currentPage = signal<number>(1);
  readonly viewGroupingMode = signal<'BY_STUDENT' | 'BY_SUBMISSION'>('BY_STUDENT');
  readonly expandedStudentKeys = signal<Set<string>>(new Set<string>());

  // 5-Level Academic Categorization State
  readonly selectedCurriculum = signal<'ALL' | CurriculumCode>('ALL');
  readonly selectedGulfCountry = signal<'ALL' | AdminGulfCountryCode>('ALL');
  readonly selectedIntlDivision = signal<'ALL' | AdminIntlDivisionCode>('ALL');
  readonly selectedGrade = signal<string>('ALL');
  readonly selectedTerm = signal<'ALL' | AcademicTermCode>('ALL');

  private isServerFiltered = false;

  registerToastEmitter(emitter: (toast: GradingToastPayload) => void): void {
    this.toastEmitter = emitter;
  }

  emitToast(toast: GradingToastPayload): void {
    this.toastEmitter(toast);
  }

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

  readonly totalItems = computed(() => this.filteredSubmissions().length);
  readonly totalPages = computed(() => Math.ceil(this.totalItems() / this.pageSize) || 1);
  readonly paginatedSubmissions = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredSubmissions().slice(start, start + this.pageSize);
  });

  init(): void {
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

  filterByStudent(studentName: string): void {
    this.viewStudentGroup(studentName);
  }

  clearStudentFilter(): void {
    this.setSearchQuery('');
  }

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

        this.emitToast({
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
        this.emitToast({ text: errMsg, type: 'error' });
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

        this.emitToast({
          text: this.langService.isArabic()
            ? `تمت استعادة ${restoredCount} تسليم إلى لوحة المعلمة`
            : `Restored ${restoredCount} submission(s) to teacher view`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isRestoringSubmissions.set(false);
        const errMsg = err?.error?.error?.message || err?.error?.message || 'تعذر استعادة التسليمات.';
        this.emitToast({ text: errMsg, type: 'error' });
      }
    });
  }
}
