import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  CANONICAL_CURRICULUM_TREE,
  GULF_COUNTRIES_DATA,
  INTERNATIONAL_DIVISIONS_DATA,
  CurriculumCode,
  CurriculumTrackTermMeta,
  AcademicTermCode,
  IStageGroupedGrades,
  formatCurriculumTermLabel
} from '../../../../core/constants/curriculum-tree.constant';
import { IGradeItemData } from '../../../../core/services/public-discovery.models';
import type { PlacementGulfCode, PlacementIntlDivisionCode } from './landing-placement-modal.models';

export type { PlacementGulfCode, PlacementIntlDivisionCode } from './landing-placement-modal.models';

@Component({
  selector: 'app-landing-placement-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './landing-placement-modal.component.html',
  styleUrl: './landing-placement-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingPlacementModalComponent {
  readonly langService = inject(LangService);

  readonly canonicalCurricula = CANONICAL_CURRICULUM_TREE;
  readonly gulfCountries = GULF_COUNTRIES_DATA;
  readonly intlDivisions = INTERNATIONAL_DIVISIONS_DATA;

  readonly isOpen = input<boolean>(false);
  readonly curriculum = input<CurriculumCode>('EGYPTIAN');
  readonly gulfCountry = input<PlacementGulfCode>('SA');
  readonly intlDivision = input<PlacementIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly grade = input<string>('SEC_3');
  readonly gradeGroups = input<readonly IStageGroupedGrades<IGradeItemData>[]>([]);
  readonly hasTerms = input<boolean>(true);
  readonly activeAcademicTerm = input<AcademicTermCode>('TERM_1');
  readonly tracks = input<readonly CurriculumTrackTermMeta[] | undefined>(undefined);

  readonly activeTermDisplayLabel = computed<string>(() =>
    formatCurriculumTermLabel({
      curriculum: this.curriculum(),
      gradeLevel: this.grade(),
      term: this.activeAcademicTerm(),
      isArabic: this.langService.isArabic(),
      tracks: this.tracks()
    })
  );

  readonly closed = output<void>();
  readonly curriculumSelected = output<CurriculumCode>();
  readonly gulfCountrySelected = output<PlacementGulfCode>();
  readonly intlDivisionSelected = output<PlacementIntlDivisionCode>();
  readonly gradeSelected = output<string>();
  readonly startPlacement = output<void>();
}
