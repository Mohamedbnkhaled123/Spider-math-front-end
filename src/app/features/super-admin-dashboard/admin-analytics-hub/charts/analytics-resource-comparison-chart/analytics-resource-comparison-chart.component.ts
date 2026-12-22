import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAdminResourceEngagementRow } from '../../../../../core/services/analytics.models';
import { IComputedResourceBar } from './analytics-resource-comparison-chart.models';

@Component({
  selector: 'app-analytics-resource-comparison-chart',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-resource-comparison-chart.component.html',
  styleUrl: './analytics-resource-comparison-chart.component.scss'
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
