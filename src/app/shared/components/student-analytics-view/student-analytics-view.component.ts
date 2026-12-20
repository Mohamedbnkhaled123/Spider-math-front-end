import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { DailyMotivationalBannerComponent } from '../daily-motivational-banner/daily-motivational-banner.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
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
  styleUrls: ['./student-analytics-view.component.scss'],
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
    if (seconds === null || Number.isNaN(seconds)) return '—';
    const rounded = Math.max(0, Math.round(seconds));
    const isAr = this.langService.isArabic();
    if (rounded < 60) {
      return isAr ? `${rounded} ث` : `${rounded}s`;
    }
    const mins = Math.floor(rounded / 60);
    const rem = rounded % 60;
    if (rem === 0) return isAr ? `${mins} د` : `${mins}m`;
    return isAr ? `${mins} د ${rem} ث` : `${mins}m ${rem}s`;
  }

  getAssessmentTypeLabel(type: string): string {
    const isAr = this.langService.isArabic();
    if (type === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
    if (type === 'COMPREHENSIVE_EXAM') return isAr ? 'امتحان شامل' : 'Comprehensive';
    return isAr ? 'كويز' : 'Quiz';
  }

  formatDueDate(iso: string | null): string {
    if (!iso) return '';
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      return new Intl.DateTimeFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US', {
        month: 'short',
        day: 'numeric'
      }).format(date);
    } catch {
      return '';
    }
  }
}
