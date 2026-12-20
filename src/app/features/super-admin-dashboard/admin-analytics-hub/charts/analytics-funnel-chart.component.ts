import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface IFunnelStageItem {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly conversionPct: number;
  readonly color: string;
}

interface IComputedFunnelTrapezoid extends IFunnelStageItem {
  readonly polygonPoints: string;
  readonly centerY: number;
  readonly dropOffFromPrev: number | null;
}

@Component({
  selector: 'app-analytics-funnel-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4" data-testid="conversion-funnel-chart">
      <!-- Proportional SVG Funnel -->
      <div class="w-full rounded-xl border border-surface-border/70 bg-surface-bg/50 px-3 py-3">
        <svg
          viewBox="0 0 420 176"
          class="w-full h-auto max-h-44 overflow-visible"
          role="img"
          [attr.aria-label]="ariaLabel()"
        >
          <!-- Center guide hairline -->
          <line
            x1="210"
            y1="4"
            x2="210"
            y2="172"
            stroke="var(--surface-border)"
            stroke-opacity="0.35"
            stroke-dasharray="3 4"
            stroke-width="1"
          />

          @for (stage of trapezoids(); track stage.key; let idx = $index) {
            <g
              tabindex="0"
              role="button"
              [attr.aria-label]="stage.label + ': ' + stage.count + ' (' + stage.conversionPct + '%)'"
              (mouseenter)="activeKey.set(stage.key)"
              (mouseleave)="activeKey.set(null)"
              (focus)="activeKey.set(stage.key)"
              (blur)="activeKey.set(null)"
              class="cursor-pointer outline-none"
            >
              <polygon
                [attr.points]="stage.polygonPoints"
                [attr.fill]="stage.color"
                [attr.fill-opacity]="activeKey() === stage.key ? 0.34 : 0.22"
                [attr.stroke]="stage.color"
                [attr.stroke-width]="activeKey() === stage.key ? 2 : 1.25"
                class="transition-[fill-opacity,stroke-width] duration-200"
              />
              <text
                x="210"
                [attr.y]="stage.centerY - 3"
                text-anchor="middle"
                fill="var(--text-primary)"
                font-size="14"
                font-weight="600"
                class="font-numeric"
              >
                {{ stage.count }}
              </text>
              <text
                x="210"
                [attr.y]="stage.centerY + 13"
                text-anchor="middle"
                fill="var(--text-secondary)"
                font-size="11"
              >
                {{ stage.label }} ({{ stage.conversionPct }}%)
              </text>
            </g>
          }
        </svg>
      </div>

      <!-- Accessible 3-Stage Metric Breakdown -->
      <div class="grid grid-cols-3 gap-2.5 text-start">
        @for (stage of trapezoids(); track stage.key; let idx = $index) {
          <div
            tabindex="0"
            (mouseenter)="activeKey.set(stage.key)"
            (mouseleave)="activeKey.set(null)"
            (focus)="activeKey.set(stage.key)"
            (blur)="activeKey.set(null)"
            class="p-3 rounded-xl border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary space-y-1"
            [class.border-brand-primary]="activeKey() === stage.key"
            [class.bg-surface-bg]="activeKey() === stage.key"
            [class.border-surface-border]="activeKey() !== stage.key"
            [class.bg-surface-bg/70]="activeKey() !== stage.key"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                [style.background-color]="stage.color"
                aria-hidden="true"
              ></span>
              <span class="text-xs text-text-secondary truncate">{{ stage.label }}</span>
            </div>
            <span class="text-lg sm:text-xl font-semibold font-numeric text-text-primary block">
              {{ stage.count }}
            </span>
            <span
              class="text-xs font-numeric font-medium block"
              [style.color]="idx === 0 ? 'var(--text-muted)' : stage.color"
            >
              {{ stage.conversionPct }}%
            </span>
          </div>
        }
      </div>
    </div>
  `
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
