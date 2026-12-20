import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAdminResourceEngagementRow } from '../../../../core/services/analytics.models';

interface IComputedResourceBar {
  readonly resourceId: string;
  readonly title: string;
  readonly isHandout: boolean;
  readonly viewsCount: number;
  readonly uniqueStudentsCount: number;
  readonly conversionRatePct: number;
  readonly viewsWidthPct: number;
  readonly studentsWidthPct: number;
}

@Component({
  selector: 'app-analytics-resource-comparison-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bars().length > 0) {
      <div
        class="rounded-xl border border-surface-border/80 bg-surface-bg/50 p-4 space-y-4"
        data-testid="resource-comparison-chart"
      >
        <!-- Chart Header & Legend -->
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-medium text-text-secondary">{{ chartTitle() }}</span>
          <div class="flex items-center gap-4">
            <span class="inline-flex items-center gap-1.5 text-text-secondary">
              <span class="w-2.5 h-2.5 rounded-sm bg-brand-primary" aria-hidden="true"></span>
              <span>{{ viewsLabel() }}</span>
            </span>
            <span class="inline-flex items-center gap-1.5 text-text-secondary">
              <span class="w-2.5 h-2.5 rounded-sm" style="background-color: var(--color-brand-cyan);" aria-hidden="true"></span>
              <span>{{ studentsLabel() }}</span>
            </span>
          </div>
        </div>

        <!-- Paired Horizontal Comparison Bars -->
        <div class="space-y-3">
          @for (bar of bars(); track bar.resourceId) {
            <div
              tabindex="0"
              (mouseenter)="activeId.set(bar.resourceId)"
              (mouseleave)="activeId.set(null)"
              (focus)="activeId.set(bar.resourceId)"
              (blur)="activeId.set(null)"
              class="p-2.5 rounded-xl border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary space-y-2"
              [class.border-brand-primary]="activeId() === bar.resourceId"
              [class.bg-surface-card]="activeId() === bar.resourceId"
              [class.border-transparent]="activeId() !== bar.resourceId"
            >
              <div class="flex items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-medium text-text-primary truncate">{{ bar.title }}</span>
                  <span class="px-1.5 py-0.5 rounded-md border border-surface-border bg-surface-card text-xs text-text-muted shrink-0">
                    {{ bar.isHandout ? handoutLabel() : quizLabel() }}
                  </span>
                </div>
                <div class="flex items-center gap-3 shrink-0 font-numeric text-xs">
                  <span class="font-semibold text-text-primary">{{ bar.viewsCount }}</span>
                  <span class="text-text-secondary">/ {{ bar.uniqueStudentsCount }}</span>
                  @if (bar.isHandout) {
                    <span class="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                      {{ bar.conversionRatePct }}%
                    </span>
                  }
                </div>
              </div>

              <!-- Paired Bars with Hairline Grid -->
              <div class="relative space-y-1.5">
                <div class="h-2 rounded-full bg-surface-border/50 overflow-hidden">
                  <div
                    class="h-full rounded-full bg-brand-primary transition-[width] duration-300"
                    [style.width.%]="bar.viewsWidthPct"
                  ></div>
                </div>
                <div class="h-1.5 rounded-full bg-surface-border/40 overflow-hidden">
                  <div
                    class="h-full rounded-full transition-[width] duration-300"
                    style="background-color: var(--color-brand-cyan);"
                    [style.width.%]="bar.studentsWidthPct"
                  ></div>
                </div>
              </div>
            </div>
          }
        </div>

        <!-- Scale Footer -->
        <div class="flex items-center justify-between text-xs font-numeric text-text-muted pt-1 border-t border-surface-border/50">
          <span>0</span>
          <span>{{ midScale() }}</span>
          <span>{{ maxScale() }}</span>
        </div>
      </div>
    }
  `
})
export class AnalyticsResourceComparisonChartComponent {
  readonly items = input.required<ReadonlyArray<IAdminResourceEngagementRow>>();
  readonly chartTitle = input<string>('');
  readonly viewsLabel = input<string>('');
  readonly studentsLabel = input<string>('');
  readonly handoutLabel = input<string>('');
  readonly quizLabel = input<string>('');

  readonly activeId = signal<string | null>(null);

  readonly topItems = computed(() =>
    [...this.items()]
      .sort((a, b) => b.viewsCount - a.viewsCount)
      .slice(0, 6)
  );

  readonly maxScale = computed(() => {
    const maxVal = Math.max(1, ...this.topItems().map((r) => Math.max(r.viewsCount, r.uniqueStudentsCount)));
    return maxVal;
  });

  readonly midScale = computed(() => Math.round(this.maxScale() / 2));

  readonly bars = computed<IComputedResourceBar[]>(() => {
    const scale = this.maxScale();
    return this.topItems().map((item) => ({
      resourceId: item.resourceId,
      title: item.titleSnapshot,
      isHandout: item.resourceType === 'LECTURE_PDF',
      viewsCount: item.viewsCount,
      uniqueStudentsCount: item.uniqueStudentsCount,
      conversionRatePct: item.conversionRatePct,
      viewsWidthPct: Math.max(2, Math.round((item.viewsCount / scale) * 100)),
      studentsWidthPct: Math.max(2, Math.round((item.uniqueStudentsCount / scale) * 100))
    }));
  });
}
