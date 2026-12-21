import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import {
  AssessmentCategoryFilter,
  AssessmentGroupMode,
  IAssessmentFilterOption
} from '../assessment-studio-grouping.helper';

@Component({
  selector: 'app-assessment-studio-filter-bar',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './assessment-studio-filter-bar.component.html',
  styleUrl: './assessment-studio-filter-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentStudioFilterBarComponent {
  readonly langService = inject(LangService);

  readonly searchQuery = input<string>('');
  readonly selectedUnit = input<string>('ALL');
  readonly selectedCategory = input<AssessmentCategoryFilter>('ALL');
  readonly groupMode = input<AssessmentGroupMode>('UNIT');
  readonly unitOptions = input<ReadonlyArray<IAssessmentFilterOption<string>>>([]);
  readonly categoryOptions = input<ReadonlyArray<IAssessmentFilterOption<AssessmentCategoryFilter>>>([]);
  readonly totalCount = input<number>(0);
  readonly filteredCount = input<number>(0);
  readonly activeFiltersCount = input<number>(0);

  readonly searchQueryChange = output<string>();
  readonly unitChange = output<string>();
  readonly categoryChange = output<AssessmentCategoryFilter>();
  readonly groupModeChange = output<AssessmentGroupMode>();
  readonly resetRequested = output<void>();

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQueryChange.emit(target?.value ?? '');
  }

  clearSearch(): void {
    this.searchQueryChange.emit('');
  }

  onUnitSelect(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.unitChange.emit(target?.value || 'ALL');
  }

  selectCategory(category: AssessmentCategoryFilter): void {
    this.categoryChange.emit(category);
  }

  selectGroupMode(mode: AssessmentGroupMode): void {
    this.groupModeChange.emit(mode);
  }
}
