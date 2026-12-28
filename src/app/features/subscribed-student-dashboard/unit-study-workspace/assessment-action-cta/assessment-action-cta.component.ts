import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { pickLocalizedLabel } from '../../../../core/utils/bilingual-display.util';
import {
  ExamTimeWindowState,
  resolveExamTimeWindowState
} from '../../../../core/utils/exam-time-window.util';
import { UnitAssessmentItem } from '../unit-study-workspace.models';

import type { IAssessmentStartRequest } from './assessment-action-cta.models';
export type { IAssessmentStartRequest } from './assessment-action-cta.models';

@Component({
  selector: 'app-assessment-action-cta',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './assessment-action-cta.component.html',
  styleUrl: './assessment-action-cta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentActionCtaComponent {
  readonly langService = inject(LangService);

  readonly assessment = input<UnitAssessmentItem | undefined>(undefined);
  readonly assessmentId = input<string>('');
  readonly variant = input<'compact' | 'full'>('full');
  readonly inline = input<boolean>(false);
  readonly respectTimeWindow = input<boolean>(false);
  readonly returnToHome = input<boolean>(false);
  readonly stopClickPropagation = input<boolean>(false);

  readonly startRequested = output<IAssessmentStartRequest>();

  readonly resolvedAssessmentId = computed(() => this.assessment()?._id || this.assessmentId());
  readonly attemptStatus = computed(() => this.assessment()?.studentAttemptStatus);
  readonly resolvedTimeWindowState = computed<ExamTimeWindowState>(() => {
    const status = this.attemptStatus();
    if (status?.timeWindowState) {
      return status.timeWindowState;
    }
    const asm = this.assessment();
    if (asm && (asm.availableFrom || asm.availableUntil)) {
      return resolveExamTimeWindowState(asm.availableFrom, asm.availableUntil);
    }
    return 'OPEN';
  });
  readonly completedAttempts = computed(() => this.attemptStatus()?.completedAttemptsCount ?? 0);
  readonly maxAttempts = computed(() => this.assessment()?.maxAttempts ?? 1);
  readonly isUnlimited = computed(() => Boolean(this.assessment()?.hasUnlimitedAttempts));
  readonly isPassed = computed(() => Boolean(this.attemptStatus()?.isPassed));
  readonly isExhausted = computed(() => {
    const asm = this.assessment();
    const status = this.attemptStatus();
    if (!asm || !status) return false;
    if (this.isUnlimited()) return false;
    return status.completedAttemptsCount >= asm.maxAttempts;
  });
  readonly hasPartialAttempts = computed(() => {
    const asm = this.assessment();
    const status = this.attemptStatus();
    if (!asm || !status) return false;
    const withinWindow = !this.respectTimeWindow() || this.resolvedTimeWindowState() === 'OPEN';
    if (this.isUnlimited()) {
      return status.completedAttemptsCount > 0 && withinWindow;
    }
    return status.completedAttemptsCount > 0 && status.completedAttemptsCount < asm.maxAttempts && withinWindow;
  });
  readonly isPublished = computed(() => this.attemptStatus()?.resultVisibility === 'PUBLISHED_TO_STUDENT_AND_PARENT');
  readonly feedbackSubmissionId = computed(() => this.attemptStatus()?.latestSubmissionId || this.resolvedAssessmentId());
  readonly queryParams = computed(() => (this.returnToHome() ? { returnToHome: 'true' } : null));

  readonly displayTitle = computed(() => {
    const asm = this.assessment();
    return pickLocalizedLabel(this.langService.isArabic(), asm?.titleAr, asm?.titleEn, '');
  });

  onLinkClick(event: MouseEvent): void {
    if (this.stopClickPropagation()) {
      event.stopPropagation();
    }
  }

  onStartClick(event: MouseEvent): void {
    if (this.stopClickPropagation()) {
      event.stopPropagation();
    }
    this.startRequested.emit({
      assessmentId: this.resolvedAssessmentId(),
      title: this.displayTitle(),
      returnHome: this.returnToHome() || undefined
    });
  }
}
