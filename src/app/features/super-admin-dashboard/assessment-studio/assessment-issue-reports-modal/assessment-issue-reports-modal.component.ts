import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { formatLocalizedDate } from '../../../../shared/utils/format-date.util';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { AssessmentStudioService, IQuestionIssueReportItem } from '../services/assessment-studio.service';

@Component({
  selector: 'app-assessment-issue-reports-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './assessment-issue-reports-modal.component.html',
  styleUrl: './assessment-issue-reports-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentIssueReportsModalComponent {
  readonly langService = inject(LangService);
  private readonly studioService = inject(AssessmentStudioService);

  readonly isOpen = input<boolean>(false);
  readonly reports = input<ReadonlyArray<IQuestionIssueReportItem>>([]);
  readonly isLoading = input<boolean>(false);
  readonly activeFilter = input<'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL'>('OPEN');

  readonly closed = output<void>();
  readonly filterChanged = output<'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL'>();
  readonly jumpToQuestionRequested = output<IQuestionIssueReportItem>();
  readonly reportsReloadRequested = output<void>();
  readonly toastRequested = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly busyId = signal<string | null>(null);

  updateStatus(report: IQuestionIssueReportItem, status: 'RESOLVED' | 'DISMISSED'): void {
    this.busyId.set(report.id);
    this.studioService.resolveIssueReport(report.id, status).subscribe({
      next: () => {
        this.busyId.set(null);
        this.reportsReloadRequested.emit();
        this.toastRequested.emit({
          text:
            status === 'RESOLVED'
              ? this.langService.isArabic()
                ? 'تم وضع علامة تم الحل على البلاغ'
                : 'Report marked as resolved'
              : this.langService.isArabic()
                ? 'تم تجاهل البلاغ'
                : 'Report dismissed',
          type: 'success'
        });
      },
      error: () => {
        this.busyId.set(null);
        this.toastRequested.emit({
          text: this.langService.isArabic() ? 'تعذر تحديث حالة البلاغ' : 'Failed to update report status',
          type: 'error'
        });
      }
    });
  }

  formatDate(iso: string): string {
    return formatLocalizedDate(iso, this.langService.isArabic(), 'medium');
  }
}
