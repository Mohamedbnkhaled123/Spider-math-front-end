import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAnalyticsSegmentBarItem } from './analytics-segmented-bar.models';
export type { IAnalyticsSegmentBarItem } from './analytics-segmented-bar.models';

@Component({
  selector: 'app-analytics-segmented-bar',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-segmented-bar.component.html',
  styleUrl: './analytics-segmented-bar.component.scss'
})
export class AnalyticsSegmentedBarComponent {
  readonly segments = input.required<ReadonlyArray<IAnalyticsSegmentBarItem>>();
  readonly testId = input<string>('segmented-breakdown-bar');
}
