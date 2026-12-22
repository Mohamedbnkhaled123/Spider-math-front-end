import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IStudentAnalyticsConsistency } from '../../../../core/services/analytics.models';

import type { IChartPoint } from './analytics-trend-chart.models';

@Component({
  selector: 'app-analytics-trend-chart',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './analytics-trend-chart.component.html',
  styleUrl: './analytics-trend-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AnalyticsTrendChartComponent {
  readonly langService = inject(LangService);
  readonly consistency = input.required<IStudentAnalyticsConsistency>();

  readonly gridLevels = [
    { pct: 100, y: 24 },
    { pct: 75, y: 63 },
    { pct: 50, y: 102 },
    { pct: 25, y: 141 },
    { pct: 0, y: 180 }
  ];

  readonly chartPoints = computed<IChartPoint[]>(() => {
    const series = this.consistency().recentSeries ?? [];
    if (series.length === 0) return [];
    const isAr = this.langService.isArabic();
    const leftPad = 48;
    const rightPad = 24;
    const usableW = 600 - leftPad - rightPad;
    const count = series.length;

    return series.map((item, idx) => {
      const pct = Math.max(0, Math.min(100, Math.round(item.percentage)));
      const x = count === 1 ? leftPad + usableW / 2 : leftPad + (idx / (count - 1)) * usableW;
      const y = 180 - (pct / 100) * 156;
      const rawTitle = isAr ? (item.titleAr || item.titleEn) : (item.titleEn || item.titleAr);
      const shortLabel = isAr ? `${idx + 1}` : `#${idx + 1}`;
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        percentage: pct,
        title: rawTitle || shortLabel,
        shortLabel
      };
    });
  });

  readonly polylinePoints = computed<string>(() =>
    this.chartPoints()
      .map((p) => `${p.x},${p.y}`)
      .join(' ')
  );

  readonly areaPoints = computed<string>(() => {
    const pts = this.chartPoints();
    if (pts.length < 2) return '';
    const first = pts[0];
    const last = pts[pts.length - 1];
    return `${first.x},180 ${pts.map((p) => `${p.x},${p.y}`).join(' ')} ${last.x},180`;
  });

  readonly statusBadgeClass = computed<string>(() => {
    const status = this.consistency().status;
    if (status === 'STABLE') {
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25';
    }
    if (status === 'FLUCTUATING') {
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25';
    }
    return 'bg-surface-bg text-text-muted border-surface-border';
  });
}
