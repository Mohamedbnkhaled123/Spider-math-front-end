import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent, AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminTab, AnalyticsSnapshot } from '../../super-admin-dashboard.models';

interface IOperationMetricCard {
  readonly key: string;
  readonly labelAr: string;
  readonly labelEn: string;
  readonly value: number;
  readonly icon: AppIconName;
  readonly targetTab: AdminTab;
  readonly accentClass: string;
  readonly badgeBgClass: string;
}

@Component({
  selector: 'app-analytics-operations-summary',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section
      data-testid="hub-operations-summary"
      class="rounded-2xl border border-surface-border bg-surface-card p-5 space-y-4"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="text-start space-y-0.5">
          <h3 class="text-sm sm:text-base font-semibold text-text-primary flex items-center gap-2">
            <app-icon name="activity" [size]="18" [strokeWidth]="1.75" className="text-brand-primary dark:text-brand-accent" />
            <span>{{ langService.isArabic() ? 'ملخص المهام والعمليات' : 'Operations Overview' }}</span>
          </h3>
          <p class="text-xs text-text-secondary">
            {{ langService.isArabic() ? 'الأجهزة المعلقة، التصحيح، الطلاب المسجلون، والعملاء الجدد — اضغطي للانتقال المباشر' : 'Pending devices, grading, students, and leads — select any item to open' }}
          </p>
        </div>
        <span class="px-2.5 py-1 rounded-lg border border-surface-border bg-surface-bg text-xs font-numeric font-semibold text-text-secondary">
          {{ pendingTotal() }} {{ langService.isArabic() ? 'معلّق' : 'pending' }}
        </span>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        @for (card of cards(); track card.key) {
          <button
            type="button"
            [attr.data-testid]="'ops-card-' + card.key"
            (click)="tabRequested.emit(card.targetTab)"
            class="p-4 rounded-xl border border-surface-border bg-surface-bg/70 hover:border-brand-primary transition-colors text-start flex items-center justify-between gap-3 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            <div class="min-w-0 space-y-1">
              <span class="text-xs text-text-secondary block truncate">
                {{ langService.isArabic() ? card.labelAr : card.labelEn }}
              </span>
              @if (isLoading() && card.value === 0) {
                <span class="inline-block h-6 w-10 rounded-md bg-surface-border/50 skeleton-shimmer"></span>
              } @else {
                <span class="text-xl sm:text-2xl font-semibold font-numeric block" [ngClass]="card.accentClass">
                  {{ card.value }}
                </span>
              }
            </div>
            <div
              class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              [ngClass]="card.badgeBgClass"
            >
              <app-icon [name]="card.icon" [size]="18" [strokeWidth]="1.75" />
            </div>
          </button>
        }
      </div>
    </section>
  `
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
