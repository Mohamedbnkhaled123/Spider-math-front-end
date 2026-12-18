import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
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
  imports: [CommonModule, AppIconComponent],
  templateUrl: './student-details-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentDetailsModalComponent {
  readonly langService = inject(LangService);

  readonly student = input<StudentAdminSummary | null>(null);
  readonly isUpdatingArchiveStudentId = input<string | null>(null);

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
      this.langService.isArabic()
    );
  }

  formatTermLabel(student: StudentAdminSummary): string {
    return getTermDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      student.academicTerm,
      this.langService.isArabic()
    );
  }
}
