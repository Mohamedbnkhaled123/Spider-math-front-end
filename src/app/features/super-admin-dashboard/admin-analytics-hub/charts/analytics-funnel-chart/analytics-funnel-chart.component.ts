import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

import { IFunnelStageItem, IComputedFunnelTrapezoid } from './analytics-funnel-chart.models';
export type { IFunnelStageItem } from './analytics-funnel-chart.models';

@Component({
  selector: 'app-analytics-funnel-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-funnel-chart.component.html',
  styleUrl: './analytics-funnel-chart.component.scss'
})
export class AnalyticsFunnelChartComponent {
  readonly stages = input.required<ReadonlyArray<IFunnelStageItem>>();
  readonly ariaLabel = input<string>('Visitor conversion funnel chart');

  readonly activeKey = signal<string | null>(null);

  readonly trapezoids = computed<IComputedFunnelTrapezoid[]>(() => {
    const items = this.stages();
    if (items.length === 0) return [];

    const maxVal = Math.max(1, ...items.map((s) => s.count));
    const svgWidth = 420;
    const centerX = svgWidth / 2;
    const maxBarWidth = 376;
    const minBarWidth = 148;
    const stageHeight = 46;
    const gapY = 12;

    const widths = items.map((s, idx) => {
      if (maxVal === 1 && s.count === 0) {
        return maxBarWidth - idx * 54;
      }
      const ratio = Math.max(0, Math.min(1, s.count / maxVal));
      return minBarWidth + (maxBarWidth - minBarWidth) * Math.sqrt(ratio);
    });

    return items.map((stage, idx) => {
      const yTop = 6 + idx * (stageHeight + gapY);
      const yBottom = yTop + stageHeight;
      const topW = widths[idx] ?? minBarWidth;
      const nextW = widths[idx + 1];
      const bottomW =
        nextW !== undefined ? Math.max(minBarWidth * 0.85, (topW + nextW) / 2) : Math.max(minBarWidth * 0.82, topW * 0.88);

      const xTopLeft = (centerX - topW / 2).toFixed(1);
      const xTopRight = (centerX + topW / 2).toFixed(1);
      const xBotRight = (centerX + bottomW / 2).toFixed(1);
      const xBotLeft = (centerX - bottomW / 2).toFixed(1);

      const prev = idx > 0 ? items[idx - 1] : null;
      const dropOff = prev ? Math.max(0, prev.count - stage.count) : null;

      return {
        ...stage,
        polygonPoints: `${xTopLeft},${yTop} ${xTopRight},${yTop} ${xBotRight},${yBottom} ${xBotLeft},${yBottom}`,
        centerY: yTop + stageHeight / 2,
        dropOffFromPrev: dropOff
      };
    });
  });
}
