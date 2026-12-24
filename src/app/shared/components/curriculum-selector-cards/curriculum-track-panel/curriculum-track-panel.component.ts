import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent, AppIconName } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  CurriculumCode,
  AcademicTermCode,
  GULF_COUNTRIES_DATA,
  IGulfCountryData,
  IInternationalDivisionData,
  formatCurriculumTermLabel
} from '../../../../core/constants/curriculum-tree.constant';
import { IGradeQuizzesResponse, IGradeQuizItem } from '../../../../core/services/public-discovery.models';
import { ICurriculumUiCard, IGradeLevelAvailability, IStageGradesGroup } from '../curriculum-selector-cards.models';
import {
  StageFilterType,
  resolveDivisionIcon,
  resolveGradeMathIcon,
  resolveGradeDisplayTitle,
  resolveGradeStageLabel,
  resolveGradeSubtitle,
  resolveGulfCountryShortNameAr
} from '../curriculum-grade-resolver.util';
import { CurriculumUnitsViewComponent } from '../curriculum-units-view/curriculum-units-view.component';

import type { IStageFilterButton } from './curriculum-track-panel.models';
export type { IStageFilterButton } from './curriculum-track-panel.models';

@Component({
  selector: 'app-curriculum-track-panel',
  standalone: true,
  imports: [CommonModule, AppIconComponent, CurriculumUnitsViewComponent],
  templateUrl: './curriculum-track-panel.component.html',
  styleUrl: './curriculum-track-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumTrackPanelComponent {
  readonly langService = inject(LangService);
  readonly gulfCountries = GULF_COUNTRIES_DATA;

  readonly selectedCurriculum = input.required<ICurriculumUiCard>();
  readonly selectedCurriculumCode = input.required<CurriculumCode>();
  readonly modalStep = input<'GRADES' | 'UNITS'>('GRADES');
  readonly activeStageFilter = input<StageFilterType>('ALL');
  readonly selectedIntlDivision = input<'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'>('AMERICAN_CURRICULUM');
  readonly intlDivisions = input<readonly IInternationalDivisionData[]>([]);
  readonly selectedGulfCountry = input<'SA' | 'QA' | 'AE' | 'KW'>('SA');
  readonly activeGulfCountry = input.required<IGulfCountryData>();
  readonly hasOtherGrades = input<boolean>(false);
  readonly otherStageLabel = input<string>('');
  readonly stagedGradeGroups = input<readonly IStageGradesGroup[]>([]);
  readonly flatFilteredGrades = input<readonly IGradeLevelAvailability[]>([]);

  // Step 2 (Units & Quizzes) inputs
  readonly currentSelectedGrade = input<IGradeLevelAvailability | undefined>(undefined);
  readonly currentCurriculumHasTerms = input<boolean>(true);
  readonly selectedTermCode = input<AcademicTermCode>('TERM_1');
  readonly publishedUnits = input<readonly any[]>([]);
  readonly isLoadingUnits = input<boolean>(false);
  readonly gradeQuizzesData = input<IGradeQuizzesResponse>({ units: [], generalQuizzes: [] });
  readonly totalGradeQuizzesCount = input<number>(0);
  readonly isLoadingGradeQuizzes = input<boolean>(false);
  readonly expandedUnitAccordions = input<ReadonlySet<string>>(new Set());

  readonly closePanel = output<void>();
  readonly backToGrades = output<void>();
  readonly stageFilterChanged = output<StageFilterType>();
  readonly gulfCountryChanged = output<'SA' | 'QA' | 'AE' | 'KW'>();
  readonly intlDivisionChanged = output<'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'>();
  readonly gradeClicked = output<IGradeLevelAvailability>();
  readonly gradePlacementStarted = output<IGradeLevelAvailability>();
  readonly currentGradePlacementStarted = output<void>();
  readonly unitCardClicked = output<any>();
  readonly unitPreviewClicked = output<any>();
  readonly watchLectureClicked = output<any>();
  readonly toggleAccordion = output<string>();
  readonly quizClicked = output<IGradeQuizItem>();

  readonly stageFilterButtons = computed<IStageFilterButton[]>(() => {
    const isAr = this.langService.isArabic();
    const curr = this.selectedCurriculumCode();
    const div = this.selectedIntlDivision();

    const buttons: IStageFilterButton[] = [
      { value: 'ALL', mobileLabel: isAr ? 'جميع المراحل' : 'All Stages', desktopLabel: isAr ? 'جميع المراحل' : 'All Stages' }
    ];

    if (curr === 'INTERNATIONAL') {
      buttons.push(
        {
          value: 'PRIMARY',
          mobileLabel: isAr ? 'الابتدائية' : 'Primary',
          desktopLabel: isAr ? (div === 'AMERICAN_CURRICULUM' ? 'الابتدائية (Elementary)' : 'الابتدائية (Primary)') : 'Primary'
        },
        {
          value: 'PREPARATORY',
          mobileLabel: isAr ? 'المتوسطة' : 'Middle',
          desktopLabel: isAr ? (div === 'AMERICAN_CURRICULUM' ? 'المتوسطة (Middle)' : 'المتوسطة (Lower Sec)') : 'Middle'
        },
        {
          value: 'SECONDARY',
          mobileLabel: isAr ? 'الثانوية' : 'Secondary',
          desktopLabel: isAr ? (div === 'AMERICAN_CURRICULUM' ? 'الثانوية (High School)' : 'الثانوية / IGCSE') : 'Secondary'
        }
      );
    } else if (curr === 'GULF') {
      buttons.push(
        { value: 'PRIMARY', mobileLabel: isAr ? 'الابتدائية' : 'Primary', desktopLabel: isAr ? 'الابتدائية' : 'Primary' },
        { value: 'PREPARATORY', mobileLabel: isAr ? 'المتوسطة' : 'Intermediate', desktopLabel: isAr ? 'المتوسطة' : 'Intermediate' },
        { value: 'SECONDARY', mobileLabel: isAr ? 'الثانوية' : 'Secondary', desktopLabel: isAr ? 'الثانوية' : 'Secondary' }
      );
    } else if (curr === 'EGYPTIAN') {
      buttons.push(
        { value: 'PRIMARY', mobileLabel: isAr ? 'الابتدائية' : 'Primary', desktopLabel: isAr ? 'الابتدائية' : 'Primary' },
        { value: 'PREPARATORY', mobileLabel: isAr ? 'الإعدادية' : 'Preparatory', desktopLabel: isAr ? 'الإعدادية' : 'Preparatory' },
        { value: 'SECONDARY', mobileLabel: isAr ? 'الثانوية' : 'Secondary', desktopLabel: isAr ? 'الثانوية' : 'Secondary' }
      );
    }

    if (curr !== 'AMERICAN' && this.hasOtherGrades()) {
      const otherLabel = this.otherStageLabel();
      buttons.push({ value: 'OTHER', mobileLabel: otherLabel, desktopLabel: otherLabel });
    }

    return buttons;
  });

  readonly currentGradeDisplayHeading = computed<string>(() => {
    const grade = this.currentSelectedGrade();
    if (!grade) return '';
    return (this.langService.isArabic() ? grade.titleAr : grade.titleEn) || this.getGradeDisplayTitle(grade);
  });

  readonly activeTermBadgeLabel = computed<string>(() => {
    if (!this.currentCurriculumHasTerms()) return '';
    const isAr = this.langService.isArabic();
    const label = formatCurriculumTermLabel({
      curriculum: this.selectedCurriculumCode(),
      gradeLevel: this.currentSelectedGrade()?.code,
      term: this.selectedTermCode(),
      isArabic: isAr,
      defaultTermIfMissing: true
    });
    return label ? `${label} ${isAr ? '(نشط)' : '(Active)'}` : '';
  });

  getDivisionIcon(name?: string, code?: string): AppIconName {
    return resolveDivisionIcon(name, code);
  }

  getGulfCountryShortNameAr(code: string): string {
    return resolveGulfCountryShortNameAr(code);
  }

  getGradeDisplayTitle(grade: IGradeLevelAvailability): string {
    return resolveGradeDisplayTitle(grade, this.selectedCurriculumCode(), this.activeGulfCountry(), this.langService.isArabic());
  }

  getGradeMathIcon(code: string) {
    return resolveGradeMathIcon(code);
  }

  getGradeStageLabel(grade: IGradeLevelAvailability): string {
    return resolveGradeStageLabel(grade, this.langService.isArabic());
  }

  getGradeSubtitle(grade: IGradeLevelAvailability): string {
    return resolveGradeSubtitle(grade, this.langService.isArabic());
  }
}
