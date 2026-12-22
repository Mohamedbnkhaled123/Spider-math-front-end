import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import { resolveEffectiveStudentCurriculum } from '../services/students-admin-api.service';

@Component({
  selector: 'app-student-subscriptions-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './student-subscriptions-modal.component.html',
  styleUrl: './student-subscriptions-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentSubscriptionsModalComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);

  readonly isOpen = input<boolean>(false);
  readonly student = input<StudentAdminSummary | null>(null);
  readonly activeSubscriptions = input.required<any[]>();
  readonly matchingUnits = input.required<any[]>();
  readonly isLoadingSubscriptions = input<boolean>(false);
  readonly isRevokingSubscription = input<string | null>(null);
  readonly isActivatingUnit = input<boolean>(false);
  readonly activationUnitId = input<string>('');
  readonly activationUnitIds = input<string[]>([]);
  readonly activationScope = input<'FULL' | 'ASSESSMENTS_ONLY'>('FULL');

  readonly activationUnitIdChange = output<string>();
  readonly activationUnitIdsChange = output<string[]>();
  readonly activationScopeChange = output<'FULL' | 'ASSESSMENTS_ONLY'>();
  readonly revokeRequested = output<any>();
  readonly activateRequested = output<void>();
  readonly closed = output<void>();

  readonly activeCount = computed(
    () =>
      this.activeSubscriptions().filter(
        (s) => s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN'
      ).length
  );

  readonly effectiveSelectedIds = computed<string[]>(() => {
    const ids = this.activationUnitIds();
    if (ids.length > 0) return ids;
    const single = this.activationUnitId();
    return single ? [single] : [];
  });

  readonly selectedCount = computed(() => this.effectiveSelectedIds().length);

  isUnitSelected(unitId: string): boolean {
    return Boolean(unitId) && this.effectiveSelectedIds().includes(unitId);
  }

  toggleUnitSelection(unitId: string): void {
    if (!unitId) return;
    const current = this.effectiveSelectedIds();
    const next = current.includes(unitId)
      ? current.filter((id) => id !== unitId)
      : [...current, unitId];
    this.emitSelection(next);
  }

  selectAllMatchingUnits(): void {
    const allIds = this.matchingUnits()
      .map((u) => String(u.id || u._id || ''))
      .filter((id) => Boolean(id));
    this.emitSelection(Array.from(new Set(allIds)));
  }

  clearSelectedUnits(): void {
    this.emitSelection([]);
  }

  private emitSelection(ids: string[]): void {
    this.activationUnitIdsChange.emit(ids);
    this.activationUnitIdChange.emit(ids[0] ?? '');
  }

  isUnitActiveForStudent(unitId: string): boolean {
    if (!unitId) return false;
    return this.activeSubscriptions().some((s) => {
      const sUnitId = s.unitPackageId || s.unit_package_id || s.unitId;
      const isActiveOrFrozen =
        s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN';
      return isActiveOrFrozen && sUnitId === unitId;
    });
  }

  getStudentTrackDisplay(student: StudentAdminSummary): string {
    const effectiveCurr = resolveEffectiveStudentCurriculum(
      student.curriculum || '',
      student.gradeLevel || ''
    );
    const currCode = effectiveCurr || student.curriculum;
    const currLabel = this.catalog.getCurriculumLabel(currCode);
    const gradeLabel = this.catalog.getGradeLabel(student.gradeLevel, currCode, student.country);
    return `${currLabel} - ${gradeLabel}`;
  }
}
