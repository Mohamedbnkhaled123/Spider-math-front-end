import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { DailyMotivationalBannerComponent } from '../daily-motivational-banner/daily-motivational-banner.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { formatCompactDuration } from '../../../core/utils/bilingual-display.util';
import { formatLocalizedDate } from '../../utils/format-date.util';
import { IStudentAnalyticsReport } from '../../../core/services/analytics.models';
import { AnalyticsTrendChartComponent } from './analytics-trend-chart/analytics-trend-chart.component';
import { AnalyticsTopicBreakdownComponent } from './analytics-topic-breakdown/analytics-topic-breakdown.component';

@Component({
  selector: 'app-student-analytics-view',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    DailyMotivationalBannerComponent,
    AnalyticsTrendChartComponent,
    AnalyticsTopicBreakdownComponent
  ],
  templateUrl: './student-analytics-view.component.html',
  styleUrl: './student-analytics-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentAnalyticsViewComponent {
  readonly langService = inject(LangService);

  readonly report = input<IStudentAnalyticsReport | null>(null);
  readonly isLoading = input<boolean>(false);
  readonly errorMessage = input<string>('');
  readonly viewerRole = input<'STUDENT' | 'ADMIN'>('STUDENT');

  readonly retryRequested = output<void>();

  formatSignedDelta(delta: number | null): string {
    if (delta === null || Number.isNaN(delta)) {
      return '—';
    }
    const rounded = Math.round(delta);
    if (rounded > 0) return `+${rounded}%`;
    return `${rounded}%`;
  }

  formatSeconds(seconds: number | null): string {
    return formatCompactDuration(this.langService.isArabic(), seconds);
  }

  getAssessmentTypeLabel(type: string): string {
    const isAr = this.langService.isArabic();
    if (type === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
    if (type === 'COMPREHENSIVE_EXAM') return isAr ? 'امتحان شامل' : 'Comprehensive';
    return isAr ? 'كويز' : 'Quiz';
  }

  formatDueDate(iso: string | null): string {
    return formatLocalizedDate(iso, this.langService.isArabic(), 'monthDay');
  }
}
