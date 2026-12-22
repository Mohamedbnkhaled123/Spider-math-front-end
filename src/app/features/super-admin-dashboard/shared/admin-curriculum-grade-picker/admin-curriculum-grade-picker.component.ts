import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CurriculumCode, IGradeOption } from '@core/models';
import { IGulfStageDefinition } from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  AdminIntlStageGroup
} from '../admin-curriculum-catalog.service';

const CURRICULUM_CODES: readonly CurriculumCode[] = [
  'EGYPTIAN',
  'GULF',
  'INTERNATIONAL',
  'AMERICAN'
];

@Component({
  selector: 'app-admin-curriculum-grade-picker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-curriculum-grade-picker.component.html',
  styleUrl: './admin-curriculum-grade-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AdminCurriculumGradePickerComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);

  readonly curriculumCodes = CURRICULUM_CODES;

  readonly curriculum = input<string>('EGYPTIAN');
  readonly gradeLevel = input<string>('');
  readonly gulfCountry = input<'ALL' | AdminGulfCountryCode | null>(null);
  readonly intlDivision = input<'ALL' | AdminIntlDivisionCode | null>(null);
  readonly allowAll = input<boolean>(false);
  readonly allGradeValue = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly showLabels = input<boolean>(true);
  readonly selectBgClass = input<string>('bg-surface-bg');
  readonly testIdPrefix = input<string>('curr-picker');
  readonly curriculumTestId = input<string | null>(null);
  readonly gradeTestId = input<string | null>(null);

  readonly curriculumChange = output<string>();
  readonly gradeLevelChange = output<string>();
  readonly gulfCountryChange = output<'ALL' | AdminGulfCountryCode>();
  readonly intlDivisionChange = output<'ALL' | AdminIntlDivisionCode>();

  private readonly internalGulfCountry = signal<'ALL' | AdminGulfCountryCode>('SA');
  private readonly internalIntlDivision = signal<'ALL' | AdminIntlDivisionCode>(
    'AMERICAN_CURRICULUM'
  );

  constructor() {
    effect(() => {
      const curr = this.curriculum();
      const grade = this.gradeLevel();
      const isFilterMode = this.allowAll();
      untracked(() => {
        if (this.gulfCountry() === null && curr === 'GULF') {
          if (isFilterMode && (!grade || grade === this.allGradeValue())) {
            this.internalGulfCountry.set('ALL');
          } else if (this.internalGulfCountry() === 'ALL' && !isFilterMode) {
            this.internalGulfCountry.set('SA');
          }
        }
        if (this.intlDivision() === null && curr === 'INTERNATIONAL') {
          const detected = grade ? this.catalog.detectIntlDivisionForGrade(grade) : null;
          if (detected) {
            this.internalIntlDivision.set(detected);
          } else if (isFilterMode && (!grade || grade === this.allGradeValue())) {
            this.internalIntlDivision.set('ALL');
          } else if (this.internalIntlDivision() === 'ALL' && !isFilterMode) {
            this.internalIntlDivision.set('AMERICAN_CURRICULUM');
          }
        }
      });
    });
  }

  readonly effectiveGulfCountry = computed<'ALL' | AdminGulfCountryCode>(() => {
    const ext = this.gulfCountry();
    if (ext !== null) return ext;
    const val = this.internalGulfCountry();
    return !this.allowAll() && val === 'ALL' ? 'SA' : val;
  });

  readonly effectiveIntlDivision = computed<'ALL' | AdminIntlDivisionCode>(() => {
    const ext = this.intlDivision();
    if (ext !== null) return ext;
    const val = this.internalIntlDivision();
    return !this.allowAll() && val === 'ALL' ? 'AMERICAN_CURRICULUM' : val;
  });

  readonly showSubTrackSelector = computed<boolean>(() => {
    const curr = this.curriculum();
    return curr === 'GULF' || curr === 'INTERNATIONAL';
  });

  readonly intlDivisions = computed(() =>
    this.catalog.getIntlDivisions(this.catalog.curriculaTracks())
  );

  readonly gradeOptions = computed<IGradeOption[]>(() => {
    const curr = this.curriculum();
    if (!curr || curr === 'ALL') return [];
    return this.catalog.resolveGradesForCurriculum(
      curr as CurriculumCode,
      this.effectiveGulfCountry(),
      this.effectiveIntlDivision(),
      this.catalog.curriculaTracks()
    );
  });

  readonly gulfStages = computed<readonly IGulfStageDefinition[]>(() => {
    if (this.curriculum() !== 'GULF') return [];
    return this.catalog.getGulfStagesForCountry(this.effectiveGulfCountry());
  });

  readonly otherGulfGrades = computed<IGradeOption[]>(() => {
    if (this.curriculum() !== 'GULF') return [];
    const mapped = new Set(this.gulfStages().flatMap((s) => s.gradeCodes));
    return this.gradeOptions().filter((g) => !mapped.has(g.code));
  });

  readonly intlStages = computed<AdminIntlStageGroup[]>(() => {
    if (this.curriculum() !== 'INTERNATIONAL') return [];
    return this.catalog.getIntlStages(
      this.effectiveIntlDivision(),
      this.catalog.curriculaTracks(),
      this.langService.isArabic()
    );
  });

  readonly otherIntlGrades = computed<IGradeOption[]>(() => {
    if (this.curriculum() !== 'INTERNATIONAL') return [];
    const mapped = new Set(this.intlStages().flatMap((s) => s.gradeCodes));
    return this.gradeOptions().filter((g) => !mapped.has(g.code));
  });

  readonly gradeFieldLabel = computed<string>(() => {
    const isAr = this.langService.isArabic();
    if (this.curriculum() === 'AMERICAN') {
      return isAr ? 'قسم السات / المسار' : 'SAT Section / Track';
    }
    return isAr ? 'الصف الدراسي' : 'Grade Level';
  });

  readonly isGradeSelectDisabled = computed<boolean>(() => {
    if (this.disabled()) return true;
    const curr = this.curriculum();
    return this.allowAll() && (!curr || curr === 'ALL');
  });

  getCurriculumLabel(code: CurriculumCode): string {
    return this.catalog.getCurriculumTrackName(
      code,
      this.catalog.curriculaTracks(),
      this.langService.isArabic()
    );
  }

  getGradesForGulfStage(stage: IGulfStageDefinition): IGradeOption[] {
    const codeSet = new Set(stage.gradeCodes);
    return this.gradeOptions().filter((g) => codeSet.has(g.code));
  }

  getGradesForIntlStage(stage: AdminIntlStageGroup): IGradeOption[] {
    const codeSet = new Set(stage.gradeCodes);
    return this.gradeOptions().filter((g) => codeSet.has(g.code));
  }

  onCurriculumSelect(nextCurr: string): void {
    const normalized = nextCurr || (this.allowAll() ? 'ALL' : 'EGYPTIAN');
    this.curriculumChange.emit(normalized);

    const nextGulf: 'ALL' | AdminGulfCountryCode = this.allowAll() ? 'ALL' : 'SA';
    const nextIntl: 'ALL' | AdminIntlDivisionCode = this.allowAll()
      ? 'ALL'
      : 'AMERICAN_CURRICULUM';

    if (normalized === 'GULF') {
      this.internalGulfCountry.set(nextGulf);
      this.gulfCountryChange.emit(nextGulf);
    } else if (normalized === 'INTERNATIONAL') {
      this.internalIntlDivision.set(nextIntl);
      this.intlDivisionChange.emit(nextIntl);
    }

    if (this.allowAll()) {
      this.gradeLevelChange.emit(this.allGradeValue());
      return;
    }

    const nextGrades = this.catalog.resolveGradesForCurriculum(
      normalized as CurriculumCode,
      nextGulf,
      nextIntl,
      this.catalog.curriculaTracks()
    );
    if (nextGrades.length > 0 && !nextGrades.some((g) => g.code === this.gradeLevel())) {
      this.gradeLevelChange.emit(nextGrades[0].code);
    }
  }

  onGulfCountrySelect(nextCountry: 'ALL' | AdminGulfCountryCode): void {
    this.internalGulfCountry.set(nextCountry);
    this.gulfCountryChange.emit(nextCountry);

    if (this.allowAll()) {
      const nextGrades = this.catalog.resolveGradesForCurriculum(
        'GULF',
        nextCountry,
        this.effectiveIntlDivision(),
        this.catalog.curriculaTracks()
      );
      if (
        this.gradeLevel() &&
        this.gradeLevel() !== this.allGradeValue() &&
        !nextGrades.some((g) => g.code === this.gradeLevel())
      ) {
        this.gradeLevelChange.emit(this.allGradeValue());
      }
      return;
    }

    const nextGrades = this.catalog.resolveGradesForCurriculum(
      'GULF',
      nextCountry,
      this.effectiveIntlDivision(),
      this.catalog.curriculaTracks()
    );
    if (nextGrades.length > 0 && !nextGrades.some((g) => g.code === this.gradeLevel())) {
      this.gradeLevelChange.emit(nextGrades[0].code);
    }
  }

  onIntlDivisionSelect(nextDiv: 'ALL' | AdminIntlDivisionCode): void {
    this.internalIntlDivision.set(nextDiv);
    this.intlDivisionChange.emit(nextDiv);

    const nextGrades = this.catalog.resolveGradesForCurriculum(
      'INTERNATIONAL',
      this.effectiveGulfCountry(),
      nextDiv,
      this.catalog.curriculaTracks()
    );

    if (this.allowAll()) {
      if (
        this.gradeLevel() &&
        this.gradeLevel() !== this.allGradeValue() &&
        !nextGrades.some((g) => g.code === this.gradeLevel())
      ) {
        this.gradeLevelChange.emit(this.allGradeValue());
      }
      return;
    }

    if (nextGrades.length > 0 && !nextGrades.some((g) => g.code === this.gradeLevel())) {
      this.gradeLevelChange.emit(nextGrades[0].code);
    }
  }

  onGradeSelect(nextGrade: string): void {
    this.gradeLevelChange.emit(nextGrade);
  }
}

