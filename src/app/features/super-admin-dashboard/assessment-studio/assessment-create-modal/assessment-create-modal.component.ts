import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AcademicTermCode, CurriculumCode } from '@core/models';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { AdminGulfCountryCode, AdminIntlDivisionCode } from '../../shared/admin-curriculum-catalog.service';
import { AssessmentLectureOption, AssessmentSettingsFormValue } from '../assessment-studio.models';
import { AssessmentSettingsFormComponent } from '../assessment-settings-form/assessment-settings-form.component';

@Component({
  selector: 'app-assessment-create-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, AssessmentSettingsFormComponent],
  templateUrl: './assessment-create-modal.component.html',
  styleUrl: './assessment-create-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentCreateModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);
  readonly formValue = input.required<AssessmentSettingsFormValue>();
  readonly gulfCountry = input<AdminGulfCountryCode>('SA');
  readonly intlDivision = input<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly isRefSheetActive = input<boolean>(false);
  readonly isSaving = input<boolean>(false);
  readonly errorMessage = input<string | null>(null);
  readonly subtitleText = input<string | null>(null);
  readonly showScopeSelectors = input<boolean>(true);
  readonly showPlacementToggle = input<boolean>(true);
  readonly placementConflictTitle = input<string | null>(null);
  readonly showXpReward = input<boolean>(false);
  readonly availableLectures = input<AssessmentLectureOption[]>([]);

  readonly formValueChange = output<AssessmentSettingsFormValue>();
  readonly assessmentTypeSelected = output<'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'>();
  readonly curriculumChanged = output<CurriculumCode>();
  readonly gulfCountryChanged = output<AdminGulfCountryCode>();
  readonly intlDivisionChanged = output<AdminIntlDivisionCode>();
  readonly gradeChanged = output<string>();
  readonly termChanged = output<AcademicTermCode>();
  readonly multiModuleToggled = output<void>();
  readonly refSheetActiveChanged = output<boolean>();
  readonly refSheetUploaded = output<string>();
  readonly refSheetRemoved = output<void>();
  readonly errorDismissed = output<void>();
  readonly saveRequested = output<void>();
  readonly closed = output<void>();
}
