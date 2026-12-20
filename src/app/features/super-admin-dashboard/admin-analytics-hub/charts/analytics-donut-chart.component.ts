import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface IDonutChartSlice {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly pct: number;
  readonly color: string;
}

interface IComputedDonutArc extends IDonutChartSlice {
  readonly dashArray: string;
  readonly dashOffset: number;
}

@Component({
  selector: 'app-analytics-donut-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex flex-col sm:flex-row items-center gap-5"
      data-testid="curriculum-donut-chart"
    >
      <!-- SVG Ring -->
      <div class="relative w-40 h-40 shrink-0">
        <svg
          viewBox="0 0 180 180"
          class="w-full h-full -rotate-90 overflow-visible"
          role="img"
          [attr.aria-label]="ariaLabel()"
        >
          <!-- Subtle base track -->
          <circle
            cx="90"
            cy="90"
            r="66"
            fill="none"
            stroke="var(--surface-border)"
            stroke-opacity="0.35"
            stroke-width="18"
          />

          @if (total() > 0) {
            @for (arc of arcs(); track arc.key) {
              @if (arc.value > 0) {
                <circle
                  cx="90"
                  cy="90"
                  r="66"
                  fill="none"
                  [attr.stroke]="arc.color"
                  [attr.stroke-width]="activeKey() === arc.key ? 22 : 18"
                  [attr.stroke-dasharray]="arc.dashArray"
                  [attr.stroke-dashoffset]="arc.dashOffset"
                  stroke-linecap="butt"
                  tabindex="0"
                  role="button"
                  [attr.aria-label]="arc.label + ': ' + arc.value + ' (' + arc.pct + '%)'"
                  (mouseenter)="activeKey.set(arc.key)"
                  (mouseleave)="activeKey.set(null)"
                  (focus)="activeKey.set(arc.key)"
                  (blur)="activeKey.set(null)"
                  class="cursor-pointer outline-none transition-[stroke-width,opacity] duration-200"
                  [style.opacity]="activeKey() && activeKey() !== arc.key ? 0.38 : 1"
                />
              }
            }
          } @else {
            <circle
              cx="90"
              cy="90"
              r="66"
              fill="none"
              stroke="var(--surface-border)"
              stroke-dasharray="6 6"
              stroke-width="14"
              stroke-opacity="0.6"
            />
          }
        </svg>

        <!-- Center Dynamic Readout -->
        <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          @if (activeSlice(); as slice) {
            <span class="text-xl font-semibold font-numeric text-text-primary leading-tight">
              {{ slice.pct }}%
            </span>
            <span class="text-xs font-medium text-text-secondary truncate max-w-[100px] mt-0.5">
              {{ slice.label }}
            </span>
            <span class="text-xs font-numeric text-text-muted">
              {{ slice.value }}
            </span>
          } @else {
            <span class="text-2xl font-semibold font-numeric text-text-primary leading-tight">
              {{ total() }}
            </span>
            <span class="text-xs text-text-muted mt-0.5 truncate max-w-[100px]">
              {{ centerLabel() }}
            </span>
          }
        </div>
      </div>

      <!-- Accessible Interactive Legend -->
      <div class="w-full min-w-0 flex-1 space-y-2">
        @for (row of slices(); track row.key) {
          <div
            tabindex="0"
            (mouseenter)="activeKey.set(row.key)"
            (mouseleave)="activeKey.set(null)"
            (focus)="activeKey.set(row.key)"
            (blur)="activeKey.set(null)"
            class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors cursor-default outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            [class.border-brand-primary]="activeKey() === row.key"
            [class.bg-surface-bg]="activeKey() === row.key"
            [class.border-surface-border/60]="activeKey() !== row.key"
            [class.bg-surface-bg/40]="activeKey() !== row.key"
          >
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="w-2.5 h-2.5 rounded-full shrink-0"
                [style.background-color]="row.color"
                aria-hidden="true"
              ></span>
              <span class="text-xs font-medium text-text-primary truncate">{{ row.label }}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0 text-xs font-numeric">
              <span class="font-semibold text-text-primary">{{ row.value }}</span>
              <span class="text-text-muted min-w-[36px] text-end">{{ row.pct }}%</span>
            </div>
          </div>
        }
      </div>
    </div>
  `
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
