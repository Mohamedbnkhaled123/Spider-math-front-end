import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { formatCompactDuration } from '../../../../core/utils/bilingual-display.util';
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
  styleUrl: './analytics-topic-breakdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AnalyticsTopicBreakdownComponent {
  readonly langService = inject(LangService);
  readonly topicMastery = input.required<IStudentAnalyticsTopicMasteryItem[]>();
  readonly questionTypeSplit = input.required<IStudentAnalyticsQuestionTypeSplit>();
  readonly timePerQuestion = input.required<IStudentAnalyticsTimePerQuestion>();

  formatDuration(seconds: number | null): string {
    return formatCompactDuration(this.langService.isArabic(), seconds);
  }
}
