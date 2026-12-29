import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  hasArabicChars as checkArabicChars,
  pickLocalizedLabel
} from '../../../../core/utils/bilingual-display.util';
import { formatLocalizedDate } from '../../../../shared/utils/format-date.util';
import {
  StudentCompletedGradeItem,
  StudentDueQuizItem
} from '../student-overview.models';
import { IStudentQuizGroup, groupStudentQuizzes } from './student-quizzes-grouping.util';

export type QuizCategoryFilter = 'ALL' | 'GENERAL_QUIZ' | 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM';

@Component({
  selector: 'app-student-quizzes-grades-section',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './student-quizzes-grades-section.component.html',
  styleUrl: './student-quizzes-grades-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentQuizzesGradesSectionComponent {
  readonly langService = inject(LangService);

  readonly mode = input<'BOTH' | 'QUIZZES_ONLY' | 'GRADES_ONLY'>('BOTH');
  readonly dueQuizzes = input<ReadonlyArray<StudentDueQuizItem>>([]);
  readonly completedGrades = input<ReadonlyArray<StudentCompletedGradeItem>>([]);
  readonly isLoadingUnits = input<boolean>(false);
  readonly isSubmissionsSynced = input<boolean>(false);
  readonly gradedCompletedCount = input<number>(0);

  readonly showQuizzes = computed(() => this.mode() === 'BOTH' || this.mode() === 'QUIZZES_ONLY');
  readonly showGrades = computed(() => this.mode() === 'BOTH' || this.mode() === 'GRADES_ONLY');
  readonly isDedicatedPage = computed(() => this.mode() !== 'BOTH');

  readonly quizStartRequested = output<StudentDueQuizItem>();

  readonly activeQuizFilter = signal<QuizCategoryFilter>('ALL');

  readonly quizCountAll = computed(() => this.dueQuizzes().length);
  readonly quizCountGeneral = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'GENERAL_QUIZ').length);
  readonly quizCountLecture = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'LECTURE_QUIZ').length);
  readonly quizCountHomework = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'HOMEWORK').length);
  readonly quizCountComprehensive = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'COMPREHENSIVE_EXAM').length);

  readonly filteredDueQuizzes = computed(() => {
    const filter = this.activeQuizFilter();
    const list = this.dueQuizzes();
    if (filter === 'ALL') return list;
    return list.filter(q => q.categoryType === filter);
  });

  readonly groupedDueQuizzes = computed<readonly IStudentQuizGroup[]>(() =>
    groupStudentQuizzes(this.filteredDueQuizzes())
  );

  readonly collapsedGroupKeys = signal<ReadonlySet<string>>(new Set());

  isGroupCollapsed(key: string): boolean {
    return this.collapsedGroupKeys().has(key);
  }

  toggleGroupCollapse(key: string): void {
    this.collapsedGroupKeys.update((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  setQuizFilter(filter: QuizCategoryFilter): void {
    this.activeQuizFilter.set(filter);
  }

  onStartQuiz(quiz: StudentDueQuizItem): void {
    this.quizStartRequested.emit(quiz);
  }

  pickBilingual(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  getGradeBadgeLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    const isPending = grade.isPending || grade.status === 'PENDING_REVIEW' || grade.score === null;
    if (isAr) {
      if (grade.gradeLabelAr) {
        return grade.gradeLabelAr.replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, '').trim() || (isPending ? 'في انتظار التصحيح اليدوي' : 'معتمد');
      }
      return isPending ? 'في انتظار التصحيح اليدوي' : 'معتمد';
    }
    if (grade.gradeLabelEn && !checkArabicChars(grade.gradeLabelEn)) {
      return grade.gradeLabelEn;
    }
    if (isPending) return 'Pending Manual Review';
    const rawAr = (grade.gradeLabelAr || '').trim();
    if (rawAr.startsWith('ممتاز')) return 'Excellent';
    if (rawAr.startsWith('جيد جداً')) return 'Very Good';
    if (rawAr.startsWith('جيد')) return 'Good';
    if (rawAr.startsWith('يحتاج')) return 'Needs Review';
    return 'Approved';
  }

  getGradedByLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    const isPending = grade.isPending || grade.status === 'PENDING_REVIEW' || grade.score === null;
    if (isAr) {
      return grade.gradedByAr || grade.gradedBy || (isPending ? 'في انتظار التصحيح اليدوي' : 'م/ هبة عبدالوهاب');
    }
    if (grade.gradedByEn && !checkArabicChars(grade.gradedByEn)) {
      return grade.gradedByEn;
    }
    return isPending ? 'Pending Manual Review' : 'Eng. Heba Abdelwahab';
  }

  getGradedDateLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    if (grade.gradedAtIso) {
      return formatLocalizedDate(grade.gradedAtIso, isAr, 'medium');
    }
    if (isAr) return grade.gradedDateAr || '';
    if (grade.gradedDateEn && !checkArabicChars(grade.gradedDateEn)) return grade.gradedDateEn;
    return checkArabicChars(grade.gradedDateAr) ? '' : (grade.gradedDateAr || '');
  }
}
