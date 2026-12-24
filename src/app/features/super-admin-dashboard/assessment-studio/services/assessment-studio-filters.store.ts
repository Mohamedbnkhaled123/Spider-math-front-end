import { Injectable, computed, inject, signal } from '@angular/core';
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

@Injectable()
export class AssessmentStudioFiltersStore {
  private readonly catalogStore = inject(AssessmentStudioCatalogStore);

  readonly searchQuery = signal<string>('');
  readonly selectedUnitFilter = signal<string>('ALL');
  readonly selectedCategoryFilter = signal<AssessmentCategoryFilter>('ALL');
  readonly groupMode = signal<AssessmentGroupMode>('UNIT');
  readonly collapsedGroupKeys = signal<ReadonlySet<string>>(new Set());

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

  readonly displayedAssessments = computed(() => {
    const filtered = this.filteredAssessments();
    if (this.hasActiveFilters()) {
      return filtered;
    }
    return filtered.slice(0, this.catalogStore.visibleCount());
  });

  readonly groupedDisplayedAssessments = computed<IAssessmentGroup[]>(() =>
    groupAssessments(this.displayedAssessments(), this.groupMode())
  );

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
  }

  resetUnitAndSearchOnScopeChange(): void {
    this.selectedUnitFilter.set('ALL');
    this.selectedCategoryFilter.set('ALL');
    this.searchQuery.set('');
    this.collapsedGroupKeys.set(new Set());
  }
}
