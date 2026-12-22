import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IAdminUsageAndFunnel } from '../../../../core/services/analytics.models';
import {
  AnalyticsDonutChartComponent,
  IDonutChartSlice
} from '../charts/analytics-donut-chart/analytics-donut-chart.component';
import {
  AnalyticsFunnelChartComponent,
  IFunnelStageItem
} from '../charts/analytics-funnel-chart/analytics-funnel-chart.component';
import { AnalyticsRadialGaugeComponent } from '../charts/analytics-radial-gauge/analytics-radial-gauge.component';
import { AnalyticsResourceComparisonChartComponent } from '../charts/analytics-resource-comparison-chart/analytics-resource-comparison-chart.component';
import {
  ALL_ANALYTICS_WIDGET_KEYS,
  AnalyticsWidgetKey
} from '../analytics-hub-categories.config';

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
  styleUrl: './analytics-hub-usage-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AnalyticsHubUsagePanelComponent {
  readonly langService = inject(LangService);

  readonly usageAndFunnel = input.required<IAdminUsageAndFunnel>();
  readonly selectedWidgets = input<ReadonlySet<AnalyticsWidgetKey>>(
    new Set(ALL_ANALYTICS_WIDGET_KEYS)
  );

  readonly showCurriculum = computed(() => this.selectedWidgets().has('CURRICULUM_BREAKDOWN'));
  readonly showFunnel = computed(() => this.selectedWidgets().has('CONVERSION_FUNNEL'));
  readonly showBounce = computed(() => this.selectedWidgets().has('LANDING_BOUNCE'));
  readonly showResources = computed(() => this.selectedWidgets().has('RESOURCE_ENGAGEMENT'));

  readonly growthVisibleCount = computed(
    () =>
      (this.showCurriculum() ? 1 : 0) +
      (this.showFunnel() ? 1 : 0) +
      (this.showBounce() ? 1 : 0)
  );

  getGrowthSpanClass(defaultSpan: string): string {
    const count = this.growthVisibleCount();
    if (count <= 1) return 'lg:col-span-12';
    if (count === 2) return 'lg:col-span-6';
    return defaultSpan;
  }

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
