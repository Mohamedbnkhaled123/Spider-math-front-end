import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import {
  AllQuizSubmissionItem,
  PendingEssayGrading,
  StudentQuizGroup,
  getAssessmentTypeBadge,
  isEssayQuestionType
} from '../interactive-grading-studio.models';

import type { StudentQuizSummaryEntry } from './submissions-feed-views.models';
export type { StudentQuizSummaryEntry } from './submissions-feed-views.models';

@Component({
  selector: 'app-submissions-feed-views',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './submissions-feed-views.component.html',
  styleUrl: './submissions-feed-views.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubmissionsFeedViewsComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);

  readonly activeStudioTab = input.required<'SUBMISSIONS' | 'CANVAS'>();
  readonly viewGroupingMode = input.required<'BY_STUDENT' | 'BY_SUBMISSION'>();
  readonly isLoadingSubmissions = input<boolean>(false);
  readonly isLoading = input<boolean>(false);

  readonly studentGroups = input.required<StudentQuizGroup[]>();
  readonly paginatedSubmissions = input.required<AllQuizSubmissionItem[]>();
  readonly filteredPendingSubmissions = input.required<PendingEssayGrading[]>();

  readonly expandedStudentKeys = input.required<Set<string>>();
  readonly searchQuery = input<string>('');
  readonly selectedSubmissionIds = input.required<Set<string>>();
  readonly studentQuizSummaryMap = input.required<Map<string, StudentQuizSummaryEntry>>();

  readonly isApprovingId = input<string | null>(null);
  readonly isRestoringSubmissions = input<boolean>(false);

  readonly toggleStudentGroupSelectionRequested = output<StudentQuizGroup>();
  readonly toggleStudentExpandedRequested = output<string>();
  readonly toggleSubmissionSelectionRequested = output<string>();
  readonly viewStudentGroupRequested = output<string>();
  readonly approveSubmissionRequested = output<AllQuizSubmissionItem>();
  readonly editFinalScoreRequested = output<AllQuizSubmissionItem>();
  readonly openAnswersInspectorRequested = output<AllQuizSubmissionItem>();
  readonly restoreSubmissionRequested = output<string[]>();
  readonly deleteSubmissionRequested = output<string[]>();
  readonly openCanvasGradingRequested = output<PendingEssayGrading>();

  isStudentExpanded(key: string): boolean {
    if (this.searchQuery().trim()) {
      return true;
    }
    return this.expandedStudentKeys().has(key);
  }

  isStudentGroupSelected(group: StudentQuizGroup): boolean {
    if (!group.quizzes || group.quizzes.length === 0) return false;
    const selected = this.selectedSubmissionIds();
    return group.quizzes.every((q) => selected.has(q.id));
  }

  getStudentPendingQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    const key = studentId || haCode || studentName || '';
    return this.studentQuizSummaryMap().get(key)?.pending ?? 0;
  }

  getStudentInProgressQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    const key = studentId || haCode || studentName || '';
    return this.studentQuizSummaryMap().get(key)?.inProgress ?? 0;
  }

  getStudentPublishedQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    const key = studentId || haCode || studentName || '';
    return this.studentQuizSummaryMap().get(key)?.published ?? 0;
  }

  getTypeBadge(type?: 'QUIZ' | 'EXAM' | 'HOMEWORK') {
    return getAssessmentTypeBadge(type, this.langService.isArabic());
  }

  getEssayBadge(sub: AllQuizSubmissionItem): { label: string; isPending: boolean } | null {
    const essays = (sub.answers || []).filter((a) => isEssayQuestionType(a.questionType));
    if (essays.length === 0 && !sub.hasEssayQuestions) return null;
    const pendingCount = essays.filter((a) => Boolean(a.isPendingManualGrading)).length;
    const isArabic = this.langService.isArabic();
    if (sub.status !== 'IN_PROGRESS' && pendingCount > 0) {
      return {
        label: isArabic ? `${pendingCount} مقالي للتصحيح` : `${pendingCount} essay to grade`,
        isPending: true
      };
    }
    return {
      label:
        essays.length > 0
          ? isArabic
            ? `مقالي (${essays.length})`
            : `Essay (${essays.length})`
          : isArabic
            ? 'يحتوي مقالي'
            : 'Has Essay',
      isPending: false
    };
  }

  formatDateTime(iso?: string, fallback?: string): string {
    if (iso) {
      const parsed = new Date(iso);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
          dateStyle: 'short',
          timeStyle: 'short'
        });
      }
    }
    return fallback || '—';
  }

  formatTime(iso?: string, fallback?: string): string {
    if (iso) {
      const parsed = new Date(iso);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit'
        });
      }
    }
    return fallback || '—';
  }
}
