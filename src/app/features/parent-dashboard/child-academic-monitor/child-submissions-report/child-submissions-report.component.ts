import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { pickLocalizedLabel } from '../../../../core/utils/bilingual-display.util';
import { isYoutubeCommunityPost } from '../../../../core/utils/youtube-url.util';
import {
  AssessmentCategoryType,
  ChildSubmissionSummary,
  ChildUnitWatchMetric
} from '../child-academic-monitor.models';

@Component({
  selector: 'app-child-submissions-report',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './child-submissions-report.component.html',
  styleUrl: './child-submissions-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class ChildSubmissionsReportComponent {
  readonly langService = inject(LangService);

  readonly childId = input<string>('');
  readonly submissions = input<ReadonlyArray<ChildSubmissionSummary>>([]);
  readonly units = input<ReadonlyArray<ChildUnitWatchMetric>>([]);

  readonly youtubeSolutionRequested = output<string>();

  readonly selectedCategoryFilter = signal<AssessmentCategoryType>('ALL');
  readonly selectedUnitFilter = signal<string>('ALL');
  readonly isGroupedByUnit = signal<boolean>(false);

  readonly expandedSubmissionIds = signal<Set<string>>(new Set<string>());
  readonly selectedReviewSubmission = signal<ChildSubmissionSummary | null>(null);

  private lastChildId = '';

  constructor() {
    effect(() => {
      const nextChildId = this.childId();
      if (nextChildId !== this.lastChildId) {
        this.lastChildId = nextChildId;
        this.selectedCategoryFilter.set('ALL');
        this.selectedUnitFilter.set('ALL');
        this.expandedSubmissionIds.set(new Set<string>());
        this.selectedReviewSubmission.set(null);
      }
    });
  }

  toggleSubmissionDetails(submissionId: string): void {
    this.expandedSubmissionIds.update(set => {
      const next = new Set(set);
      if (next.has(submissionId)) {
        next.delete(submissionId);
      } else {
        next.add(submissionId);
      }
      return next;
    });
  }

  isSubmissionExpanded(submissionId: string): boolean {
    return this.expandedSubmissionIds().has(submissionId);
  }

  openSubmissionReviewModal(sub: ChildSubmissionSummary): void {
    this.selectedReviewSubmission.set(sub);
  }

  closeSubmissionReviewModal(): void {
    this.selectedReviewSubmission.set(null);
  }

  setCategoryFilter(category: AssessmentCategoryType): void {
    this.selectedCategoryFilter.set(category);
  }

  setUnitFilter(unit: string): void {
    this.selectedUnitFilter.set(unit);
  }

  toggleGroupByUnit(): void {
    this.isGroupedByUnit.update(v => !v);
  }

  readonly availableUnits = computed<string[]>(() => {
    const unitsSet = new Set<string>();
    for (const sub of this.submissions()) {
      if (sub.unitTitleAr) {
        unitsSet.add(sub.unitTitleAr);
      }
    }
    for (const u of this.units()) {
      if (u.unitTitleAr) {
        unitsSet.add(u.unitTitleAr);
      }
    }
    return Array.from(unitsSet);
  });

  readonly filteredSubmissions = computed<ChildSubmissionSummary[]>(() => {
    const cat = this.selectedCategoryFilter();
    const unit = this.selectedUnitFilter();

    return this.submissions().filter(s => {
      const matchCat = cat === 'ALL' || s.category === cat;
      const matchUnit = unit === 'ALL' || s.unitTitleAr === unit;
      return matchCat && matchUnit;
    });
  });

  readonly groupedSubmissionsByUnit = computed<{ unitTitle: string; submissions: ChildSubmissionSummary[] }[]>(() => {
    const subs = this.filteredSubmissions();
    const groupMap = new Map<string, ChildSubmissionSummary[]>();

    for (const s of subs) {
      const unitKey =
        (this.langService.isArabic() ? s.unitTitleAr : s.unitTitleEn) ||
        (this.langService.isArabic() ? 'تقييم عام' : 'General Assessment');
      if (!groupMap.has(unitKey)) {
        groupMap.set(unitKey, []);
      }
      groupMap.get(unitKey)!.push(s);
    }

    return Array.from(groupMap.entries()).map(([unitTitle, submissions]) => ({
      unitTitle,
      submissions
    }));
  });

  readonly submissionsStats = computed(() => {
    const subs = this.submissions();
    if (subs.length === 0) {
      return {
        totalCount: 0,
        quizzesCount: 0,
        quizzesGradedCount: 0,
        quizzesAvg: 0,
        homeworkCount: 0,
        homeworkGradedCount: 0,
        homeworkAvg: 0,
        examsCount: 0,
        examsGradedCount: 0,
        examsAvg: 0
      };
    }

    const quizzes = subs.filter(s => s.category === 'QUIZ');
    const homework = subs.filter(s => s.category === 'HOMEWORK');
    const exams = subs.filter(s => s.category === 'EXAM');

    const getGraded = (items: ChildSubmissionSummary[]) =>
      items.filter(i => !i.isPendingReview && !i.isInProgress && !i.isResultLocked && i.scorePercentage !== null);

    const calcAvg = (gradedItems: ChildSubmissionSummary[]) => {
      if (gradedItems.length === 0) return 0;
      const sum = gradedItems.reduce((acc, curr) => acc + (curr.scorePercentage ?? 0), 0);
      return Math.round(sum / gradedItems.length);
    };

    const gradedQuizzes = getGraded(quizzes);
    const gradedHomework = getGraded(homework);
    const gradedExams = getGraded(exams);

    return {
      totalCount: subs.length,
      quizzesCount: quizzes.length,
      quizzesGradedCount: gradedQuizzes.length,
      quizzesAvg: calcAvg(gradedQuizzes),
      homeworkCount: homework.length,
      homeworkGradedCount: gradedHomework.length,
      homeworkAvg: calcAvg(gradedHomework),
      examsCount: exams.length,
      examsGradedCount: gradedExams.length,
      examsAvg: calcAvg(gradedExams)
    };
  });

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  isYoutubePost(url?: string | null): boolean {
    return isYoutubeCommunityPost(url);
  }

  requestYoutubeSolution(url?: string | null): void {
    if (url) {
      this.youtubeSolutionRequested.emit(url);
    }
  }

  formatRevealTime(iso?: string | null): string {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch {
      return '';
    }
  }
}
