import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AcademicTermCode, CurriculumCode, IGradeOption } from '@core/models';
import {
  IGulfStageDefinition,
  INTERNATIONAL_DIVISIONS_DATA,
  curriculumHasTerms
} from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { ImageCompressorUploaderComponent } from '../../../../shared/components/image-compressor-uploader/image-compressor-uploader.component';
import {
  ADMIN_GULF_COUNTRIES,
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import { AssessmentLectureOption, AssessmentSettingsFormValue } from '../assessment-studio.models';
import {
  AssessmentScheduleAndModulesComponent,
  AssessmentSettingsFieldPatch
} from './assessment-schedule-and-modules/assessment-schedule-and-modules.component';

@Component({
  selector: 'app-assessment-settings-form',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    ImageCompressorUploaderComponent,
    AssessmentScheduleAndModulesComponent
  ],
  templateUrl: './assessment-settings-form.component.html',
  styleUrl: './assessment-settings-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentSettingsFormComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);

  readonly mode = input<'create' | 'edit'>('create');
  readonly formValue = input.required<AssessmentSettingsFormValue>();
  readonly gulfCountry = input<AdminGulfCountryCode>('SA');
  readonly intlDivision = input<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly isRefSheetActive = input<boolean>(false);
  readonly hasEssayQuestions = input<boolean>(false);
  readonly submissionsCount = input<number>(0);
  readonly showTypeSelector = input<boolean>(true);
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

  readonly gulfCountries = ADMIN_GULF_COUNTRIES;
  readonly attemptOptions = [
    { value: 1, labelAr: 'محاولة واحدة', labelEn: '1 Attempt' },
    { value: 2, labelAr: 'محاولتان', labelEn: '2 Attempts' },
    { value: 3, labelAr: '3 محاولات', labelEn: '3 Attempts' },
    { value: 99, labelAr: 'غير محدود', labelEn: 'Unlimited' }
  ];

  readonly hasTerms = computed(() =>
    curriculumHasTerms(
      this.formValue().curriculum,
      this.formValue().gradeLevel,
      this.catalog.curriculaTracks()
    )
  );
  readonly isScopeLocked = computed(() => this.mode() === 'edit' && this.submissionsCount() > 0);
  readonly isLectureGateActive = computed(
    () => Boolean(this.formValue().lectureId) && this.formValue().requiresPassToUnlockNext !== false
  );
  readonly intlDivisions = computed(() => this.catalog.getIntlDivisions());

  readonly gradeOptions = computed<IGradeOption[]>(() =>
    this.catalog.resolveGradesForCurriculum(
      this.formValue().curriculum,
      this.gulfCountry(),
      this.intlDivision()
    )
  );

  readonly gulfStages = computed<readonly IGulfStageDefinition[]>(() =>
    this.catalog.getGulfStagesForCountry(this.gulfCountry())
  );

  readonly otherGulfGrades = computed<IGradeOption[]>(() => {
    const stageCodes = new Set(this.gulfStages().flatMap((s) => s.gradeCodes));
    return this.gradeOptions().filter((g) => !stageCodes.has(g.code));
  });

  readonly intlStages = computed(() => this.catalog.getIntlStages(this.intlDivision()));

  readonly otherIntlGrades = computed<IGradeOption[]>(() => {
    const allStageCodes = new Set(
      INTERNATIONAL_DIVISIONS_DATA.flatMap((d) => d.stages.flatMap((s) => s.gradeCodes))
    );
    const activeDiv = this.intlDivision();
    return this.gradeOptions().filter((g) => {
      if (allStageCodes.has(g.code)) return false;
      if (g.divisionCode && g.divisionCode !== activeDiv) return false;
      return true;
    });
  });

  getCurriculumTrackName(code: CurriculumCode): string {
    return this.catalog.getCurriculumTrackName(code);
  }

  getGradesForGulfStage(stage: IGulfStageDefinition): IGradeOption[] {
    return this.gradeOptions().filter((g) => stage.gradeCodes.includes(g.code));
  }

  getGradesForIntlStage(stage: { gradeCodes: readonly string[] }): IGradeOption[] {
    const opts = this.gradeOptions();
    return stage.gradeCodes
      .map((code) => opts.find((g) => g.code === code))
      .filter((g): g is IGradeOption => Boolean(g));
  }

  patchField<K extends keyof AssessmentSettingsFormValue>(
    key: K,
    value: AssessmentSettingsFormValue[K]
  ): void {
    this.formValueChange.emit({
      ...this.formValue(),
      [key]: value
    });
  }

  onChildFieldPatched(patch: AssessmentSettingsFieldPatch): void {
    this.patchField(patch.key, patch.value);
  }

  onChildFieldsPatched(patch: Partial<AssessmentSettingsFormValue>): void {
    this.formValueChange.emit({
      ...this.formValue(),
      ...patch
    });
  }

  isAttemptSelected(val: number): boolean {
    const current = this.formValue().maxAttempts;
    return val === 99 ? current >= 90 : current === val;
  }
}
