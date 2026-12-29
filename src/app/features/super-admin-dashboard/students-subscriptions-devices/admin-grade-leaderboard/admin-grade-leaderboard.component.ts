import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';

export interface IRankedAdminStudent {
  readonly rank: number;
  readonly student: StudentAdminSummary;
}

const DEFAULT_VISIBLE_TOP_COUNT = 6;

@Component({
  selector: 'app-admin-grade-leaderboard',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './admin-grade-leaderboard.component.html',
  styleUrl: './admin-grade-leaderboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminGradeLeaderboardComponent {
  readonly langService = inject(LangService);
  private readonly catalog = inject(AdminCurriculumCatalogService);

  readonly students = input.required<readonly StudentAdminSummary[]>();
  readonly selectedCurriculum = input<string>('ALL');
  readonly selectedGrade = input<string>('ALL');
  readonly selectedGradeLabel = input<string>('');
  readonly isLoading = input<boolean>(false);

  readonly studentSelected = output<StudentAdminSummary>();

  readonly isExpanded = signal<boolean>(false);
  readonly showAllRows = signal<boolean>(false);

  readonly rankedStudents = computed<readonly IRankedAdminStudent[]>(() => {
    const eligible = this.students().filter(
      (s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived
    );
    const sorted = [...eligible].sort((a, b) => {
      const xpDiff = (Number(b.totalXp) || 0) - (Number(a.totalXp) || 0);
      if (xpDiff !== 0) return xpDiff;
      return (a.name || '').localeCompare(b.name || '', 'ar');
    });
    return sorted.map((student, idx) => ({ rank: idx + 1, student }));
  });

  readonly topLeader = computed<IRankedAdminStudent | null>(() => {
    const list = this.rankedStudents();
    return list.length > 0 ? list[0] : null;
  });

  readonly visibleRankedStudents = computed<readonly IRankedAdminStudent[]>(() => {
    const all = this.rankedStudents();
    return this.showAllRows() ? all : all.slice(0, DEFAULT_VISIBLE_TOP_COUNT);
  });

  readonly canToggleShowAll = computed<boolean>(
    () => this.rankedStudents().length > DEFAULT_VISIBLE_TOP_COUNT
  );

  readonly scopeBadgeLabel = computed<string>(() => {
    const isAr = this.langService.isArabic();
    const customLabel = this.selectedGradeLabel().trim();
    if (customLabel) return customLabel;
    if (this.selectedGrade() !== 'ALL') {
      return this.catalog.getGradeLabel(
        this.selectedGrade(),
        this.selectedCurriculum() !== 'ALL' ? this.selectedCurriculum() : undefined
      );
    }
    return isAr ? 'كل الصفوف المحددة' : 'All Selected Grades';
  });

  toggleExpanded(): void {
    this.isExpanded.update((prev) => !prev);
  }

  toggleShowAll(): void {
    this.showAllRows.update((prev) => !prev);
  }

  getGradeLabel(student: StudentAdminSummary): string {
    return this.catalog.getGradeLabel(student.gradeLevel, student.curriculum);
  }

  getRankBadgeClass(rank: number): string {
    if (rank === 1) {
      return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/50';
    }
    if (rank === 2) {
      return 'bg-slate-400/20 text-slate-700 dark:text-slate-200 border-slate-400/40';
    }
    if (rank === 3) {
      return 'bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/40';
    }
    return 'bg-surface-bg text-text-secondary border-surface-border';
  }

  selectStudent(student: StudentAdminSummary): void {
    this.studentSelected.emit(student);
  }
}
