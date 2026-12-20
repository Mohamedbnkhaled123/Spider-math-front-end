import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface IAnalyticsSegmentBarItem {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly pct: number;
  readonly color: string;
}

@Component({
  selector: 'app-analytics-segmented-bar',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (segments().length > 0) {
      <div class="space-y-2" [attr.data-testid]="testId()">
        <div class="h-2.5 w-full rounded-full bg-surface-border/50 overflow-hidden flex gap-0.5">
          @for (seg of segments(); track seg.key) {
            <div
              class="h-full transition-[width] duration-300"
              [style.width.%]="seg.pct"
              [style.background-color]="seg.color"
            ></div>
          }
        </div>
        <div class="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
          @for (seg of segments(); track seg.key) {
            <span class="inline-flex items-center gap-1.5">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                [style.background-color]="seg.color"
                aria-hidden="true"
              ></span>
              <span>{{ seg.label }}</span>
              <strong class="font-numeric text-text-primary">{{ seg.count }}</strong>
            </span>
          }
        </div>
      </div>
    }
  `
})
export class AnalyticsSegmentedBarComponent {
  readonly segments = input.required<ReadonlyArray<IAnalyticsSegmentBarItem>>();
  readonly testId = input<string>('segmented-breakdown-bar');
}
