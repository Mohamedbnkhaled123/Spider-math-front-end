import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IAdminUsageAndFunnel } from '../../../../core/services/analytics.models';
import {
  AnalyticsDonutChartComponent,
  IDonutChartSlice
} from '../charts/analytics-donut-chart.component';
import {
  AnalyticsFunnelChartComponent,
  IFunnelStageItem
} from '../charts/analytics-funnel-chart.component';
import { AnalyticsRadialGaugeComponent } from '../charts/analytics-radial-gauge.component';
import { AnalyticsResourceComparisonChartComponent } from '../charts/analytics-resource-comparison-chart.component';

@Component({
  selector: 'app-analytics-hub-usage-panel',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    AnalyticsDonutChartComponent,
    AnalyticsFunnelChartComponent,
    AnalyticsRadialGaugeComponent,
    AnalyticsResourceComparisonChartComponent
  ],
  templateUrl: './analytics-hub-usage-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnalyticsHubUsagePanelComponent {
  readonly langService = inject(LangService);

  readonly usageAndFunnel = input.required<IAdminUsageAndFunnel>();

  readonly curriculumSlices = computed<IDonutChartSlice[]>(() => {
    const b = this.usageAndFunnel().curriculumBreakdown;
    const total = Math.max(1, b.totalActiveStudents);
    const isAr = this.langService.isArabic();
    return [
      {
        key: 'EGYPTIAN',
        label: isAr ? 'المصري' : 'Egyptian',
        value: b.EGYPTIAN,
        pct: Math.round((b.EGYPTIAN / total) * 100),
        color: 'var(--color-brand-primary)'
      },
      {
        key: 'AMERICAN',
        label: isAr ? 'الدبلومة الأمريكية' : 'American Diploma',
        value: b.AMERICAN,
        pct: Math.round((b.AMERICAN / total) * 100),
        color: 'var(--color-brand-cyan)'
      },
      {
        key: 'INTERNATIONAL',
        label: isAr ? 'الدولي' : 'International',
        value: b.INTERNATIONAL,
        pct: Math.round((b.INTERNATIONAL / total) * 100),
        color: 'var(--color-brand-secondary)'
      },
      {
        key: 'GULF',
        label: isAr ? 'الخليجي' : 'Gulf',
        value: b.GULF,
        pct: Math.round((b.GULF / total) * 100),
        color: 'var(--color-success)'
      }
    ];
  });

  readonly funnelStages = computed<IFunnelStageItem[]>(() => {
    const f = this.usageAndFunnel().conversionFunnel;
    const isAr = this.langService.isArabic();
    return [
      {
        key: 'PLACEMENT',
        label: isAr ? 'تحديد المستوى' : 'Placement',
        count: f.placementAttemptsCount,
        conversionPct: 100,
        color: 'var(--color-brand-primary)'
      },
      {
        key: 'REGISTERED',
        label: isAr ? 'حسابات مسجلة' : 'Registered',
        count: f.registeredAccountsCount,
        conversionPct: f.placementToRegPct,
        color: 'var(--color-brand-cyan)'
      },
      {
        key: 'SUBSCRIBED',
        label: isAr ? 'اشتراكات نشطة' : 'Subscribed',
        count: f.activeSubscriptionsCount,
        conversionPct: f.regToSubPct,
        color: 'var(--color-success)'
      }
    ];
  });
}
