import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';

export type ContentPillarKey = 'MISSING_PDF' | 'MISSING_QUIZ' | 'MISSING_MODEL_ANSWERS';

export interface IContentPillarMetric {
  readonly key: ContentPillarKey;
  readonly label: string;
  readonly total: number;
  readonly missing: number;
}

interface IComputedPillar extends IContentPillarMetric {
  readonly completed: number;
  readonly completePct: number;
  readonly missingPct: number;
}

@Component({
  selector: 'app-analytics-completeness-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3" data-testid="content-completeness-chart">
      <!-- Overall Readiness Header -->
      <div class="flex items-center justify-between gap-2 text-xs px-1">
        <span class="text-text-secondary font-medium">{{ overallLabel() }}</span>
        <span class="font-numeric font-semibold text-emerald-600 dark:text-emerald-400">
          {{ overallReadinessPct() }}%
        </span>
      </div>

      <!-- Interactive Stacked Pillar Bars -->
      <div class="space-y-2.5">
        @for (row of computedPillars(); track row.key) {
          <button
            type="button"
            (click)="pillarSelected.emit(row.key)"
            class="w-full p-3 rounded-xl border text-start transition-colors cursor-pointer space-y-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            [class.border-brand-primary]="activeKey() === row.key"
            [class.bg-brand-primary/5]="activeKey() === row.key"
            [class.border-surface-border]="activeKey() !== row.key"
            [class.bg-surface-bg/70]="activeKey() !== row.key"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-medium text-text-primary">{{ row.label }}</span>
              <div class="flex items-center gap-2 font-numeric">
                <span class="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {{ row.completePct }}%
                </span>
                <span class="text-text-muted">•</span>
                <span
                  class="font-semibold"
                  [class.text-amber-600]="row.missing > 0"
                  [class.dark:text-amber-400]="row.missing > 0"
                  [class.text-text-muted]="row.missing === 0"
                >
                  {{ row.missing }} {{ missingUnitLabel() }}
                </span>
              </div>
            </div>

            <!-- Stacked Completion Bar -->
            <div class="h-2.5 w-full rounded-full bg-surface-border/60 overflow-hidden flex">
              @if (row.completePct > 0) {
                <div
                  class="h-full bg-emerald-500/85 transition-[width] duration-300"
                  [style.width.%]="row.completePct"
                ></div>
              }
              @if (row.missingPct > 0) {
                <div
                  class="h-full bg-amber-500/80 transition-[width] duration-300"
                  [style.width.%]="row.missingPct"
                ></div>
              }
            </div>
          </button>
        }
      </div>
    </div>
  `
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
