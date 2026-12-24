import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AcademicTermCode,
  CurriculumCode,
  formatCurriculumTermLabel
} from '../../../../core/constants/curriculum-tree.constant';
import { IGradeQuizzesResponse, IGradeQuizItem } from '../../../../core/services/public-discovery.models';
import { getUnitMathTheme, getUnitMediaCounts, isUnitContentEmpty } from '../../../../core/utils/unit-math-art.util';
import {
  hasItemDiscount,
  getItemDiscountPercentage,
  getItemOriginalPriceEgp
} from '../../../../core/utils/unit-pricing.util';
import { IGradeLevelAvailability, formatPublicAssessmentTypeLabel } from '../curriculum-selector-cards.models';

@Component({
  selector: 'app-curriculum-units-view',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './curriculum-units-view.component.html',
  styleUrl: './curriculum-units-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumUnitsViewComponent {
  readonly langService = inject(LangService);

  readonly currentSelectedGrade = input<IGradeLevelAvailability | undefined>(undefined);
  readonly currentGradeTitle = input<string>('');
  readonly curriculumCode = input<CurriculumCode | string | null>(null);
  readonly currentCurriculumHasTerms = input<boolean>(true);
  readonly selectedTermCode = input<AcademicTermCode>('TERM_1');

  readonly formattedTermLabel = computed<string>(() => {
    if (!this.currentCurriculumHasTerms()) return '';
    return formatCurriculumTermLabel({
      curriculum: this.curriculumCode() ?? 'EGYPTIAN',
      gradeLevel: this.currentSelectedGrade()?.code,
      term: this.selectedTermCode(),
      isArabic: this.langService.isArabic(),
      defaultTermIfMissing: true
    });
  });
  readonly publishedUnits = input<readonly any[]>([]);
  readonly isLoadingUnits = input<boolean>(false);
  readonly gradeQuizzesData = input<IGradeQuizzesResponse>({ units: [], generalQuizzes: [] });
  readonly totalGradeQuizzesCount = input<number>(0);
  readonly isLoadingGradeQuizzes = input<boolean>(false);
  readonly expandedUnitAccordions = input<ReadonlySet<string>>(new Set());

  readonly startPlacementExam = output<void>();
  readonly unitCardClicked = output<any>();
  readonly unitPreviewClicked = output<any>();
  readonly watchLectureClicked = output<any>();
  readonly toggleAccordion = output<string>();
  readonly quizClicked = output<IGradeQuizItem>();

  getUnitMathArt(unit: any, idx: number) {
    return getUnitMathTheme(unit, idx);
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  getUnitMedia(unit: any) {
    return getUnitMediaCounts(unit);
  }

  hasDiscount(unit: any): boolean {
    return hasItemDiscount(unit);
  }

  getDiscountPercentage(unit: any): number {
    return getItemDiscountPercentage(unit);
  }

  getOriginalPrice(unit: any): number {
    return getItemOriginalPriceEgp(unit);
  }

  isExpanded(unitId: string): boolean {
    return this.expandedUnitAccordions().has(unitId);
  }

  getAssessmentTypeLabel(type?: string): string {
    return formatPublicAssessmentTypeLabel(type, this.langService.isArabic());
  }
}
