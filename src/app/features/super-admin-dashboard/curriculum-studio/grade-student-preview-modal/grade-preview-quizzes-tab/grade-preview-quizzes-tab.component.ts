import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { pickLocalizedLabel } from '../../../../../core/utils/bilingual-display.util';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { GradePreviewQuizItem } from '../grade-student-preview-modal.models';

@Component({
  selector: 'app-grade-preview-quizzes-tab',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './grade-preview-quizzes-tab.component.html',
  styleUrl: './grade-preview-quizzes-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class GradePreviewQuizzesTabComponent {
  readonly langService = inject(LangService);

  readonly previewQuizzes = input<readonly GradePreviewQuizItem[]>([]);
  readonly generalQuizzes = input<readonly GradePreviewQuizItem[]>([]);
  readonly unitAndLectureQuizzes = input<readonly GradePreviewQuizItem[]>([]);

  readonly quizPreviewRequested = output<GradePreviewQuizItem>();

  getQuizTitle(quiz: Pick<GradePreviewQuizItem, 'titleAr' | 'titleEn'>): string {
    const isAr = this.langService.isArabic();
    const fallback = isAr ? 'اختبار بدون عنوان' : 'Untitled Quiz';
    return pickLocalizedLabel(isAr, quiz.titleAr, quiz.titleEn, fallback) || fallback;
  }

  getQuizUnitLabel(quiz: Pick<GradePreviewQuizItem, 'unitTitleAr' | 'unitTitleEn'>): string {
    if (!quiz.unitTitleAr && !quiz.unitTitleEn) return '';
    return pickLocalizedLabel(this.langService.isArabic(), quiz.unitTitleAr, quiz.unitTitleEn, '');
  }

  getQuizLectureLabel(
    quiz: Pick<GradePreviewQuizItem, 'lectureTitleAr' | 'lectureTitleEn'>
  ): string {
    if (!quiz.lectureTitleAr && !quiz.lectureTitleEn) return '';
    return pickLocalizedLabel(
      this.langService.isArabic(),
      quiz.lectureTitleAr,
      quiz.lectureTitleEn,
      ''
    );
  }

  getQuizTypeLabel(
    type: GradePreviewQuizItem['assessmentType'],
    isPlacementTest = false,
    isGeneral = false
  ): string {
    const isAr = this.langService.isArabic();
    if (isPlacementTest) return isAr ? 'تحديد مستوى' : 'Placement';
    if (type === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
    if (type === 'COMPREHENSIVE_EXAM') return isAr ? 'امتحان شامل' : 'Exam';
    if (isGeneral) return isAr ? 'كويز عام' : 'General Quiz';
    return isAr ? 'كويز' : 'Quiz';
  }

  formatQuizMeta(quiz: Pick<GradePreviewQuizItem, 'questionsCount' | 'durationMinutes'>): string {
    const qCount = quiz.questionsCount;
    const mins = quiz.durationMinutes;
    if (this.langService.isArabic()) {
      const qLabel = qCount >= 3 && qCount <= 10 ? `${qCount} أسئلة` : `${qCount} سؤال`;
      return `${qLabel} • ${mins} د`;
    }
    return `${qCount} Q • ${mins} min`;
  }
}
