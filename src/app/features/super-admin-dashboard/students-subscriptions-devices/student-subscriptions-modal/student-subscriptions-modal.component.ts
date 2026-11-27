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
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import { resolveEffectiveStudentCurriculum } from '../services/students-admin-api.service';

@Component({
  selector: 'app-student-subscriptions-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './student-subscriptions-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentSubscriptionsModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);
  readonly student = input<StudentAdminSummary | null>(null);
  readonly activeSubscriptions = input.required<any[]>();
  readonly matchingUnits = input.required<any[]>();
  readonly isLoadingSubscriptions = input<boolean>(false);
  readonly isRevokingSubscription = input<string | null>(null);
  readonly isActivatingUnit = input<boolean>(false);
  readonly activationUnitId = input<string>('');
  readonly activationScope = input<'FULL' | 'ASSESSMENTS_ONLY'>('FULL');

  readonly activationUnitIdChange = output<string>();
  readonly activationScopeChange = output<'FULL' | 'ASSESSMENTS_ONLY'>();
  readonly revokeRequested = output<any>();
  readonly activateRequested = output<void>();
  readonly closed = output<void>();

  readonly activeCount = computed(
    () =>
      this.activeSubscriptions().filter(
        (s) => (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN') && !s.isExpired
      ).length
  );

  isUnitActiveForStudent(unitId: string): boolean {
    if (!unitId) return false;
    return this.activeSubscriptions().some((s) => {
      const sUnitId = s.unitPackageId || s.unit_package_id || s.unitId;
      const isActiveOrFrozen =
        (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN') && !s.isExpired;
      return isActiveOrFrozen && sUnitId === unitId;
    });
  }

  getStudentTrackDisplay(student: StudentAdminSummary): string {
    const effectiveCurr = resolveEffectiveStudentCurriculum(
      student.curriculum || '',
      student.gradeLevel || ''
    );
    return `${effectiveCurr || student.curriculum} - ${student.gradeLevel}`;
  }
}
