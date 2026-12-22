import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';

@Component({
  selector: 'app-cms-showcased-units-tab',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './cms-showcased-units-tab.component.html',
  styleUrl: './cms-showcased-units-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsShowcasedUnitsTabComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);

  readonly allUnits = input.required<any[]>();
  readonly selectedUnitIds = input.required<string[]>();
  readonly isLoading = input<boolean>(false);

  readonly selectedUnitIdsChange = output<string[]>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly selectedCurriculum = signal<string>('EGYPTIAN');

  readonly curriculumTabs = [
    { code: 'EGYPTIAN', label: 'المنهج المصري' },
    { code: 'GULF', label: 'المنهج الخليجي' },
    { code: 'INTERNATIONAL', label: 'المناهج الدولية' },
    { code: 'AMERICAN', label: 'الدبلومة الأمريكية' }
  ];

  readonly filteredUnits = computed(() => {
    const curr = this.selectedCurriculum();
    return this.allUnits().filter((u) => u.curriculum === curr);
  });

  isUnitSelected(unitId: string): boolean {
    return this.selectedUnitIds().includes(unitId);
  }

  toggleUnit(unitId: string): void {
    const current = this.selectedUnitIds();
    const exists = current.includes(unitId);
    const updated = exists ? current.filter((id) => id !== unitId) : [...current, unitId];
    this.selectedUnitIdsChange.emit(updated);
  }

  selectAllForCurriculum(): void {
    const current = new Set(this.selectedUnitIds());
    this.filteredUnits().forEach((u) => current.add(u._id));
    this.selectedUnitIdsChange.emit(Array.from(current));
    this.toastTriggered.emit({ text: 'تم تحديد كل وحدات المنهج.', type: 'success' });
  }

  deselectAllForCurriculum(): void {
    const idsToRemove = new Set(this.filteredUnits().map((u) => u._id));
    const updated = this.selectedUnitIds().filter((id) => !idsToRemove.has(id));
    this.selectedUnitIdsChange.emit(updated);
    this.toastTriggered.emit({ text: 'تم إلغاء تحديد وحدات المنهج.', type: 'warning' });
  }

  getCurriculumSelectedCount(curriculumCode: string): number {
    const selected = this.selectedUnitIds();
    return this.allUnits().filter(
      (u) => u.curriculum === curriculumCode && selected.includes(u._id)
    ).length;
  }

  getCurriculumTotalCount(curriculumCode: string): number {
    return this.allUnits().filter((u) => u.curriculum === curriculumCode).length;
  }
}
