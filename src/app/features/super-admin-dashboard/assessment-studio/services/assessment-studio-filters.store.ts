import { Injectable, computed, inject, signal } from '@angular/core';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AssessmentItem } from '../assessment-studio.models';
import {
  AssessmentCategoryFilter,
  AssessmentGroupMode,
  IAssessmentFilterOption,
  IAssessmentGroup,
  buildAssessmentCategoryOptions,
  buildAssessmentUnitOptions,
  countActiveAssessmentFilters,
  filterAssessmentsBySearchAndFacets,
  groupAssessments
} from '../assessment-studio-grouping.helper';
import { AssessmentStudioCatalogStore } from './assessment-studio-catalog.store';
import { AssessmentStudioService } from './assessment-studio.service';

@Injectable()
export class AssessmentStudioFiltersStore {
  private readonly catalogStore = inject(AssessmentStudioCatalogStore);
  private readonly studioService = inject(AssessmentStudioService);
  private readonly langService = inject(LangService);

  readonly isReorderingAssessment = signal<boolean>(false);

  readonly searchQuery = signal<string>('');
  readonly selectedUnitFilter = signal<string>('ALL');
  readonly selectedCategoryFilter = signal<AssessmentCategoryFilter>('ALL');
  readonly groupMode = signal<AssessmentGroupMode>('UNIT');
  readonly collapsedGroupKeys = signal<ReadonlySet<string>>(new Set());
  readonly groupVisibleCounts = signal<Record<string, number>>({});
  readonly groupPageStep = this.catalogStore.visibleStep;

  readonly unitFilterOptions = computed<IAssessmentFilterOption<string>[]>(() =>
    buildAssessmentUnitOptions(this.catalogStore.scopedAssessments())
  );

  readonly categoryFilterOptions = computed<IAssessmentFilterOption<AssessmentCategoryFilter>[]>(() =>
    buildAssessmentCategoryOptions(this.catalogStore.scopedAssessments())
  );

  readonly effectiveUnitFilter = computed<string>(() => {
    const selected = this.selectedUnitFilter();
    if (selected === 'ALL') return 'ALL';
    const items = this.catalogStore.scopedAssessments();
    if (items.length === 0) return selected;
    const options = this.unitFilterOptions();
    return options.some((opt) => opt.value === selected) ? selected : 'ALL';
  });

  readonly activeFiltersCount = computed<number>(() =>
    countActiveAssessmentFilters(
      this.searchQuery(),
      this.effectiveUnitFilter(),
      this.selectedCategoryFilter()
    )
  );

  readonly hasActiveFilters = computed<boolean>(() => this.activeFiltersCount() > 0);

  readonly filteredAssessments = computed(() =>
    filterAssessmentsBySearchAndFacets(
      this.catalogStore.scopedAssessments(),
      this.searchQuery(),
      this.effectiveUnitFilter(),
      this.selectedCategoryFilter()
    )
  );

  readonly allGroupedAssessments = computed<IAssessmentGroup[]>(() =>
    groupAssessments(this.filteredAssessments(), this.groupMode())
  );

  readonly displayedAssessments = computed(() => {
    const filtered = this.filteredAssessments();
    if (this.hasActiveFilters()) {
      return filtered;
    }
    if (this.groupMode() === 'FLAT') {
      return filtered.slice(0, this.catalogStore.visibleCount());
    }
    return this.allGroupedAssessments().flatMap((g) => this.getVisibleGroupItems(g));
  });

  readonly groupedDisplayedAssessments = computed<IAssessmentGroup[]>(() =>
    this.allGroupedAssessments()
  );

  getGroupVisibleLimit(groupKey: string): number {
    return this.groupVisibleCounts()[groupKey] ?? this.groupPageStep;
  }

  getVisibleGroupItems(group: IAssessmentGroup): AssessmentItem[] {
    if (this.hasActiveFilters()) return group.items;
    return group.items.slice(0, this.getGroupVisibleLimit(group.key));
  }

  getRemainingGroupCount(group: IAssessmentGroup): number {
    if (this.hasActiveFilters()) return 0;
    return Math.max(0, group.items.length - this.getGroupVisibleLimit(group.key));
  }

  getNextGroupBatchCount(group: IAssessmentGroup): number {
    return Math.min(this.groupPageStep, this.getRemainingGroupCount(group));
  }

  canShowLessGroup(group: IAssessmentGroup): boolean {
    return (
      !this.hasActiveFilters() &&
      group.items.length > this.groupPageStep &&
      this.getGroupVisibleLimit(group.key) > this.groupPageStep
    );
  }

  showMoreInGroup(groupKey: string): void {
    this.groupVisibleCounts.update((prev) => ({
      ...prev,
      [groupKey]: (prev[groupKey] ?? this.groupPageStep) + this.groupPageStep
    }));
  }

  showLessInGroup(groupKey: string): void {
    this.groupVisibleCounts.update((prev) => ({
      ...prev,
      [groupKey]: this.groupPageStep
    }));
  }

  readonly remainingCount = computed(() =>
    this.hasActiveFilters()
      ? 0
      : Math.max(0, this.filteredAssessments().length - this.displayedAssessments().length)
  );

  readonly nextBatchCount = computed(() =>
    Math.min(this.catalogStore.visibleStep, this.remainingCount())
  );

  readonly canShowMore = computed(() => !this.hasActiveFilters() && this.remainingCount() > 0);
  readonly canShowLess = computed(
    () =>
      !this.hasActiveFilters() &&
      this.filteredAssessments().length > this.catalogStore.visibleStep &&
      this.catalogStore.visibleCount() > this.catalogStore.visibleStep
  );

  setSearchQuery(value: string): void {
    this.searchQuery.set(value);
  }

  setUnitFilter(unitValue: string): void {
    this.selectedUnitFilter.set(unitValue || 'ALL');
  }

  setCategoryFilter(category: AssessmentCategoryFilter): void {
    this.selectedCategoryFilter.set(category || 'ALL');
  }

  setGroupMode(mode: AssessmentGroupMode): void {
    this.groupMode.set(mode);
    this.collapsedGroupKeys.set(new Set());
    this.groupVisibleCounts.set({});
  }

  toggleGroupCollapsed(groupKey: string): void {
    this.collapsedGroupKeys.update((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  }

  isGroupCollapsed(groupKey: string): boolean {
    if (this.hasActiveFilters()) return false;
    return this.collapsedGroupKeys().has(groupKey);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.selectedUnitFilter.set('ALL');
    this.selectedCategoryFilter.set('ALL');
    this.collapsedGroupKeys.set(new Set());
    this.groupVisibleCounts.set({});
  }

  resetUnitAndSearchOnScopeChange(): void {
    this.selectedUnitFilter.set('ALL');
    this.selectedCategoryFilter.set('ALL');
    this.searchQuery.set('');
    this.collapsedGroupKeys.set(new Set());
    this.groupVisibleCounts.set({});
  }

  moveAssessmentInList(
    list: readonly AssessmentItem[],
    index: number,
    delta: -1 | 1,
    onToast?: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void
  ): void {
    const targetIdx = index + delta;
    if (this.isReorderingAssessment() || targetIdx < 0 || targetIdx >= list.length) return;
    const movingItem = list[index];
    const targetItem = list[targetIdx];
    if (!movingItem || !targetItem) return;

    const originalFull = [...this.catalogStore.assessmentsList()];
    const fullFrom = originalFull.findIndex((a) => a.id === movingItem.id);
    const fullTo = originalFull.findIndex((a) => a.id === targetItem.id);
    if (fullFrom === -1 || fullTo === -1) return;

    const nextFull = [...originalFull];
    nextFull[fullFrom] = originalFull[fullTo];
    nextFull[fullTo] = originalFull[fullFrom];
    this.catalogStore.assessmentsList.set(nextFull);

    const reorderedGroupIds = list.map((item, i) =>
      i === index ? targetItem.id : i === targetIdx ? movingItem.id : item.id
    );
    const sharedUnitId =
      movingItem.unitId && movingItem.unitId === targetItem.unitId ? movingItem.unitId : undefined;

    this.isReorderingAssessment.set(true);
    this.studioService.reorderAssessments(reorderedGroupIds, sharedUnitId).subscribe({
      next: () => {
        this.isReorderingAssessment.set(false);
        this.studioService.invalidateAllCaches();
        onToast?.({
          text: this.langService.isArabic()
            ? 'تم حفظ ترتيب الكويزات بنجاح'
            : 'Quizzes order saved successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isReorderingAssessment.set(false);
        this.catalogStore.assessmentsList.set(originalFull);
        onToast?.({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ ترتيب الكويزات' : 'Failed to save quizzes order'),
          type: 'error'
        });
      }
    });
  }
}
