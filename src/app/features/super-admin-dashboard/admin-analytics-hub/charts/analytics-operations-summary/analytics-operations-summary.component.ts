import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent, AppIconName } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AdminTab, AnalyticsSnapshot } from '../../../super-admin-dashboard.models';
import { IOperationMetricCard } from './analytics-operations-summary.models';

@Component({
  selector: 'app-analytics-operations-summary',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './analytics-operations-summary.component.html',
  styleUrl: './analytics-operations-summary.component.scss'
})
export class AnalyticsOperationsSummaryComponent {
  readonly langService = inject(LangService);

  readonly snapshot = input.required<AnalyticsSnapshot>();
  readonly isLoading = input<boolean>(false);

  readonly tabRequested = output<AdminTab>();

  readonly pendingTotal = computed(() => {
    const s = this.snapshot();
    return (s.pendingDevicesCount || 0) + (s.pendingGradingCount || 0);
  });

  readonly cards = computed<readonly IOperationMetricCard[]>(() => {
    const s = this.snapshot();
    return [
      {
        key: 'pending-devices',
        labelAr: 'أجهزة معلقة',
        labelEn: 'Pending Devices',
        value: s.pendingDevicesCount,
        icon: 'lock',
        targetTab: 'students',
        accentClass: 'text-amber-600 dark:text-amber-400',
        badgeBgClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
      },
      {
        key: 'pending-grading',
        labelAr: 'امتحانات بانتظار التصحيح',
        labelEn: 'Awaiting Grading',
        value: s.pendingGradingCount,
        icon: 'file-text',
        targetTab: 'grading',
        accentClass: 'text-brand-primary dark:text-brand-accent',
        badgeBgClass: 'bg-brand-primary/10 text-brand-primary dark:text-brand-accent'
      },
      {
        key: 'registered-students',
        labelAr: 'الطلاب المسجلون',
        labelEn: 'Registered Students',
        value: s.registeredStudents,
        icon: 'user',
        targetTab: 'students',
        accentClass: 'text-emerald-600 dark:text-emerald-400',
        badgeBgClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
      },
      {
        key: 'new-leads',
        labelAr: 'العملاء الجدد',
        labelEn: 'New Leads',
        value: s.newLeadsCount,
        icon: 'target',
        targetTab: 'leads_cms',
        accentClass: 'text-brand-secondary',
        badgeBgClass: 'bg-brand-secondary/10 text-brand-secondary'
      }
    ];
  });
}
