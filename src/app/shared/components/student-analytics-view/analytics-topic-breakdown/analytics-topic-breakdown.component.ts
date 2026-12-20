import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  IStudentAnalyticsQuestionTypeSplit,
  IStudentAnalyticsTimePerQuestion,
  IStudentAnalyticsTopicMasteryItem
} from '../../../../core/services/analytics.models';

@Component({
  selector: 'app-analytics-topic-breakdown',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './analytics-topic-breakdown.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AnalyticsTopicBreakdownComponent {
  readonly langService = inject(LangService);
  readonly topicMastery = input.required<IStudentAnalyticsTopicMasteryItem[]>();
  readonly questionTypeSplit = input.required<IStudentAnalyticsQuestionTypeSplit>();
  readonly timePerQuestion = input.required<IStudentAnalyticsTimePerQuestion>();

  formatDuration(seconds: number | null): string {
    if (seconds === null || Number.isNaN(seconds)) {
      return '—';
    }
    const rounded = Math.max(0, Math.round(seconds));
    const isAr = this.langService.isArabic();
    if (rounded < 60) {
      return isAr ? `${rounded} ث` : `${rounded}s`;
    }
    const mins = Math.floor(rounded / 60);
    const rem = rounded % 60;
    if (rem === 0) {
      return isAr ? `${mins} د` : `${mins}m`;
    }
    return isAr ? `${mins} د ${rem} ث` : `${mins}m ${rem}s`;
  }
}
