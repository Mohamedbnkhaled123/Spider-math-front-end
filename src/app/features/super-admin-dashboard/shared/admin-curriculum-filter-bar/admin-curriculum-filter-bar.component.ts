import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AcademicTermCode,
  CurriculumCode,
  ICurriculumTrack,
  IGradeOption
} from '@core/models';
import {
  IGulfStageDefinition,
  INTERNATIONAL_DIVISIONS_DATA,
  curriculumHasTerms
} from '../../../../core/constants/curriculum-tree.constant';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  ADMIN_GULF_COUNTRIES,
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  AdminIntlStageGroup,
  AdminTrackGradeGroup
} from '../admin-curriculum-catalog.service';

@Component({
  selector: 'app-admin-curriculum-filter-bar',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './admin-curriculum-filter-bar.component.html',
  styleUrl: './admin-curriculum-filter-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AdminCurriculumFilterBarComponent {
  readonly langService = inject(LangService);
  private readonly catalog = inject(AdminCurriculumCatalogService);

  readonly tracks = input<ICurriculumTrack[] | null>(null);
  readonly selectedCurriculum = input.required<'ALL' | CurriculumCode>();
  readonly selectedGulfCountry = input<'ALL' | AdminGulfCountryCode>('ALL');
  readonly selectedIntlDivision = input<'ALL' | AdminIntlDivisionCode>('ALL');
  readonly selectedGrade = input.required<string>();
  readonly selectedTerm = input.required<'ALL' | AcademicTermCode>();

  readonly allowAll = input<boolean>(true);
  readonly headerLabelAr = input<string>('تصنيف حسب المنهج والصف:');
  readonly headerLabelEn = input<string>('Categorize by Curriculum & Grade:');
  readonly showHeader = input<boolean>(true);
  readonly testIdPrefix = input<string>('grading');

  readonly curriculumChange = output<'ALL' | CurriculumCode>();
  readonly gulfCountryChange = output<'ALL' | AdminGulfCountryCode>();
  readonly intlDivisionChange = output<'ALL' | AdminIntlDivisionCode>();
  readonly gradeChange = output<string>();
  readonly termChange = output<'ALL' | AcademicTermCode>();
  readonly resetRequested = output<void>();

  readonly gulfCountries = ADMIN_GULF_COUNTRIES;
  readonly curriculumCodes: readonly CurriculumCode[] = [
    'EGYPTIAN',
    'GULF',
    'INTERNATIONAL',
    'AMERICAN'
  ];

  readonly resolvedTracks = computed<ICurriculumTrack[]>(
    () => this.tracks() || this.catalog.curriculaTracks()
  );

  readonly currentCurriculumHasTerms = computed<boolean>(() =>
    this.tracks()
      ? curriculumHasTerms(this.selectedCurriculum(), this.selectedGrade(), this.resolvedTracks())
      : this.catalog.curriculumHasTerms(this.selectedCurriculum(), this.selectedGrade())
  );

  readonly hasActiveFilter = computed<boolean>(
    () =>
      this.selectedCurriculum() !== 'ALL' ||
      this.selectedGulfCountry() !== 'ALL' ||
      this.selectedIntlDivision() !== 'ALL' ||
      this.selectedGrade() !== 'ALL' ||
      this.selectedTerm() !== 'ALL'
  );

  readonly gradeOptions = computed<IGradeOption[]>(() => {
    const curr = this.selectedCurriculum();
    if (curr === 'ALL') return [];
    return this.catalog.resolveGradesForCurriculum(
      curr,
      this.selectedGulfCountry(),
      this.selectedIntlDivision(),
      this.resolvedTracks()
    );
  });

  readonly allTrackGradeGroups = computed<AdminTrackGradeGroup[]>(() =>
    this.catalog.buildAllTrackGradeGroups(this.resolvedTracks(), this.langService.isArabic())
  );

  readonly gulfStages = computed<readonly IGulfStageDefinition[]>(() =>
    this.catalog.getGulfStagesForCountry(this.selectedGulfCountry())
  );

  readonly otherGulfGrades = computed<IGradeOption[]>(() => {
    const stageCodes = new Set(this.gulfStages().flatMap((s) => s.gradeCodes));
    return this.gradeOptions().filter((g) => !stageCodes.has(g.code));
  });

  readonly intlDivisions = computed(() => this.catalog.getIntlDivisions(this.resolvedTracks()));

  readonly intlStages = computed<AdminIntlStageGroup[]>(() =>
    this.catalog.getIntlStages(
      this.selectedIntlDivision(),
      this.resolvedTracks(),
      this.langService.isArabic()
    )
  );

  readonly otherIntlGrades = computed<IGradeOption[]>(() => {
    const allStageCodes = new Set(
      INTERNATIONAL_DIVISIONS_DATA.flatMap((d) => d.stages.flatMap((s) => s.gradeCodes))
    );
    const activeDiv = this.selectedIntlDivision();
    return this.gradeOptions().filter((g) => {
      if (allStageCodes.has(g.code)) return false;
      if (activeDiv !== 'ALL' && g.divisionCode && g.divisionCode !== activeDiv) return false;
      return true;
    });
  });

  getCurriculumTrackName(code: CurriculumCode): string {
    return this.catalog.getCurriculumTrackName(
      code,
      this.resolvedTracks(),
      this.langService.isArabic()
    );
  }

  getGradesForGulfStage(stage: IGulfStageDefinition): IGradeOption[] {
    const options = this.gradeOptions();
    return options.filter((g) => stage.gradeCodes.includes(g.code));
  }

  getGradesForIntlStage(stage: { gradeCodes: readonly string[] }): IGradeOption[] {
    const options = this.gradeOptions();
    return stage.gradeCodes
      .map((code) => options.find((g) => g.code === code))
      .filter((g): g is IGradeOption => Boolean(g));
  }
}
