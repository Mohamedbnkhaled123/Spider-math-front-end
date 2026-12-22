import {
  Component,
  ChangeDetectionStrategy,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { pickLocalizedLabel } from '../../../../core/utils/bilingual-display.util';
import { UnitAssessmentItem } from '../unit-study-workspace.models';
import {
  AssessmentActionCtaComponent,
  IAssessmentStartRequest
} from '../assessment-action-cta/assessment-action-cta.component';

@Component({
  selector: 'app-unit-assessments-grid',
  standalone: true,
  imports: [CommonModule, AppIconComponent, AssessmentActionCtaComponent],
  templateUrl: './unit-assessments-grid.component.html',
  styleUrl: './unit-assessments-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class UnitAssessmentsGridComponent {
  readonly langService = inject(LangService);

  readonly assessments = input<ReadonlyArray<UnitAssessmentItem>>([]);
  readonly returnToHome = input<boolean>(false);

  readonly startRequested = output<IAssessmentStartRequest>();

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatScheduleDateTime(iso?: string | null): string {
    if (!iso) return '';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }

  onStartRequested(req: IAssessmentStartRequest): void {
    this.startRequested.emit(req);
  }
}
