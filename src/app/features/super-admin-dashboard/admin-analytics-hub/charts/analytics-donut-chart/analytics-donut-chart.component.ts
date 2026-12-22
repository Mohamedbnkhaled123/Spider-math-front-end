import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

import { IDonutChartSlice, IComputedDonutArc } from './analytics-donut-chart.models';
export type { IDonutChartSlice } from './analytics-donut-chart.models';

@Component({
  selector: 'app-analytics-donut-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-donut-chart.component.html',
  styleUrl: './analytics-donut-chart.component.scss'
})
export class AnalyticsDonutChartComponent {
  readonly slices = input.required<ReadonlyArray<IDonutChartSlice>>();
  readonly total = input.required<number>();
  readonly centerLabel = input<string>('');
  readonly ariaLabel = input<string>('Distribution donut chart');

  readonly activeKey = signal<string | null>(null);

  private readonly circumference = 2 * Math.PI * 66;

  readonly activeSlice = computed<IDonutChartSlice | null>(() => {
    const key = this.activeKey();
    if (!key) return null;
    return this.slices().find((s) => s.key === key) || null;
  });

  readonly arcs = computed<IComputedDonutArc[]>(() => {
    const totalVal = this.total();
    if (totalVal <= 0) return [];

    const nonZeroCount = this.slices().filter((s) => s.value > 0).length;
    const gap = nonZeroCount > 1 ? 3 : 0;
    let offset = 0;

    return this.slices().map((slice) => {
      const rawLength = (slice.value / totalVal) * this.circumference;
      const visibleLength = Math.max(0, rawLength - gap);
      const arc: IComputedDonutArc = {
        ...slice,
        dashArray: `${visibleLength.toFixed(2)} ${(this.circumference - visibleLength).toFixed(2)}`,
        dashOffset: -offset
      };
      offset += rawLength;
      return arc;
    });
  });
}
