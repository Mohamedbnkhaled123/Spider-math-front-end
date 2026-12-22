import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  ILiveAttendanceSummary,
  ILiveGroupMembershipSummary,
  LiveAttendanceStatus,
  LiveRenewalStatus
} from '../../../core/services/live-attendance.service';

@Component({
  selector: 'app-live-attendance-card',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './live-attendance-card.component.html',
  styleUrl: './live-attendance-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveAttendanceCardComponent {
  readonly langService = inject(LangService);
  readonly summary = input.required<ILiveAttendanceSummary>();
  readonly role = input<'STUDENT' | 'PARENT'>('STUDENT');

  /**
   * Surfaces the most urgent live group renewal across all active memberships
   * (RENEWAL_DUE > EXPIRING_SOON > ACTIVE, tie-broken by lowest daysRemaining).
   */
  readonly primaryRenewalGroup = computed<ILiveGroupMembershipSummary | null>(() => {
    const groups = this.summary().groups || [];
    if (groups.length === 0) return null;
    const priority: Record<LiveRenewalStatus, number> = {
      RENEWAL_DUE: 0,
      EXPIRING_SOON: 1,
      ACTIVE: 2
    };
    return [...groups].sort((a, b) => {
      const diff = priority[a.renewalStatus] - priority[b.renewalStatus];
      return diff !== 0 ? diff : a.daysRemaining - b.daysRemaining;
    })[0];
  });

  readonly groupSubtitle = computed<string>(() => {
    const groups = this.summary().groups || [];
    return groups
      .map((g) => (g.scheduleLabel ? `${g.name} (${g.scheduleLabel})` : g.name))
      .join(' • ');
  });

  getStatusLabel(status: LiveAttendanceStatus): string {
    const isAr = this.langService.isArabic();
    switch (status) {
      case 'PRESENT':
        return isAr ? 'حاضر' : 'Present';
      case 'ABSENT':
        return isAr ? 'غائب' : 'Absent';
      case 'LATE':
        return isAr ? 'متأخر' : 'Late';
      case 'EXCUSED':
        return isAr ? 'بعذر' : 'Excused';
    }
  }

  getRenewalBadgeLabel(status: LiveRenewalStatus, daysRemaining: number): string {
    const isAr = this.langService.isArabic();
    if (status === 'RENEWAL_DUE') {
      return isAr ? 'مطلوب تجديد اشتراك اللايف' : 'Live renewal due';
    }
    if (status === 'EXPIRING_SOON') {
      const safeDays = Math.max(1, daysRemaining);
      return isAr ? `يتجدد خلال ${safeDays} أيام` : `Renews in ${safeDays}d`;
    }
    return isAr ? 'اشتراك لايف نشط' : 'Live active';
  }

  formatDateLabel(dateKey: string): string {
    const parts = (dateKey || '').split('-');
    if (parts.length !== 3) return dateKey;
    return `${parts[2]}/${parts[1]}`;
  }
}
