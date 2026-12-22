import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ContentPillarKey, IContentPillarMetric, IComputedPillar } from './analytics-completeness-chart.models';
export type { ContentPillarKey, IContentPillarMetric } from './analytics-completeness-chart.models';

@Component({
  selector: 'app-analytics-completeness-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-completeness-chart.component.html',
  styleUrl: './analytics-completeness-chart.component.scss'
})
export class AnalyticsCompletenessChartComponent {
  readonly pillars = input.required<ReadonlyArray<IContentPillarMetric>>();
  readonly activeKey = input.required<ContentPillarKey>();
  readonly overallLabel = input<string>('');
  readonly missingUnitLabel = input<string>('');

  readonly pillarSelected = output<ContentPillarKey>();

  readonly computedPillars = computed<IComputedPillar[]>(() =>
    this.pillars().map((p) => {
      const safeTotal = Math.max(0, p.total);
      const safeMissing = Math.max(0, Math.min(safeTotal, p.missing));
      const completed = Math.max(0, safeTotal - safeMissing);
      const completePct = safeTotal > 0 ? Math.round((completed / safeTotal) * 100) : 100;
      const missingPct = safeTotal > 0 ? Math.max(0, 100 - completePct) : 0;
      return { ...p, completed, completePct, missingPct };
    })
  );

  readonly overallReadinessPct = computed(() => {
    const rows = this.computedPillars();
    const totalItems = rows.reduce((sum, r) => sum + r.total, 0);
    if (totalItems === 0) return 100;
    const totalCompleted = rows.reduce((sum, r) => sum + r.completed, 0);
    return Math.round((totalCompleted / totalItems) * 100);
  });
}
