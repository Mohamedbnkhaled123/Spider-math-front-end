import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { XpSourceBreakdownComponent } from '../../../../shared/components/xp-source-breakdown/xp-source-breakdown.component';
import { StudentAdminInsightsPanelComponent } from './student-admin-insights-panel/student-admin-insights-panel.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import {
  IStudentXpBreakdown,
  XpBreakdownService
} from '../../../../core/services/xp-breakdown.service';
import { formatLastSeen } from '../../../../core/utils/last-seen.util';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import {
  getCurriculumDisplayLabel,
  getGradeDisplayLabel,
  getTermDisplayLabel
} from '../student-promotion.util';
import { buildStudentWhatsAppUrl } from '../students-grouping.util';

@Component({
  selector: 'app-student-details-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, XpSourceBreakdownComponent, StudentAdminInsightsPanelComponent],
  templateUrl: './student-details-modal.component.html',
  styleUrl: './student-details-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentDetailsModalComponent {
  readonly langService = inject(LangService);
  private readonly xpBreakdownService = inject(XpBreakdownService);
  private readonly catalog = inject(AdminCurriculumCatalogService);

  readonly student = input<StudentAdminSummary | null>(null);
  readonly isUpdatingArchiveStudentId = input<string | null>(null);

  readonly xpBreakdown = signal<IStudentXpBreakdown | null>(null);
  readonly isLoadingXpBreakdown = signal<boolean>(false);
  readonly isXpBreakdownOpen = signal<boolean>(false);
  private loadedBreakdownStudentId: string | null = null;

  readonly closed = output<void>();
  readonly openSubscriptionsRequested = output<StudentAdminSummary>();
  readonly openXpRequested = output<{ student: StudentAdminSummary; defaultAmount: number }>();
  readonly openDevicesRequested = output<StudentAdminSummary>();
  readonly updateStatusRequested = output<{
    student: StudentAdminSummary;
    status: 'ACTIVE' | 'FROZEN' | 'CANCELLED';
  }>();
  readonly toggleArchiveRequested = output<{ student: StudentAdminSummary; archived: boolean }>();
  readonly toggleLeaderboardRequested = output<StudentAdminSummary>();
  readonly requestDeleteRequested = output<StudentAdminSummary>();

  constructor() {
    effect(() => {
      const s = this.student();
      if (!s || s.id !== this.loadedBreakdownStudentId) {
        this.isXpBreakdownOpen.set(false);
        this.xpBreakdown.set(null);
        this.isLoadingXpBreakdown.set(false);
        this.loadedBreakdownStudentId = null;
      }
    });
  }

  toggleXpBreakdown(): void {
    const s = this.student();
    if (!s || s.role === 'PARENT') return;

    const nextOpen = !this.isXpBreakdownOpen();
    this.isXpBreakdownOpen.set(nextOpen);
    if (!nextOpen) return;
    if (this.loadedBreakdownStudentId === s.id && this.xpBreakdown()) return;

    const targetId = s.id;
    this.isLoadingXpBreakdown.set(true);
    this.xpBreakdownService.getStudentXpBreakdown(targetId).subscribe({
      next: (data) => {
        if (this.student()?.id !== targetId) return;
        this.xpBreakdown.set(data);
        this.loadedBreakdownStudentId = targetId;
        this.isLoadingXpBreakdown.set(false);
      },
      error: () => {
        if (this.student()?.id !== targetId) return;
        this.xpBreakdown.set(null);
        this.isLoadingXpBreakdown.set(false);
      }
    });
  }

  readonly studentWhatsAppUrl = computed<string | null>(() => {
    const s = this.student();
    return s ? buildStudentWhatsAppUrl(s.phone, s.country) : null;
  });

  readonly parentWhatsAppUrl = computed<string | null>(() => {
    const s = this.student();
    return s ? buildStudentWhatsAppUrl(s.parentPhone, s.country) : null;
  });

  formatLastSeen(student: StudentAdminSummary): string {
    return formatLastSeen(student.lastSeenAt, !!student.isOnline, this.langService.isArabic());
  }

  formatCurriculumLabel(student: StudentAdminSummary): string {
    return getCurriculumDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      this.langService.isArabic()
    );
  }

  formatGradeLabel(student: StudentAdminSummary): string {
    return getGradeDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      this.langService.isArabic(),
      this.catalog.curriculaTracks()
    );
  }

  formatTermLabel(student: StudentAdminSummary): string {
    return getTermDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      student.academicTerm,
      this.langService.isArabic(),
      this.catalog.curriculaTracks()
    );
  }
}
