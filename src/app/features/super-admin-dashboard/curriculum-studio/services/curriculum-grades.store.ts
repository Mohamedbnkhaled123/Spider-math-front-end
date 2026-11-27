import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  CurriculumCode,
  ICurriculumDivision,
  ICurriculumStage,
  ICurriculumTrack,
  IGradeOption
} from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  GULF_COUNTRIES_DATA,
  IGradeLevelMeta,
  IGulfStageDefinition,
  INTERNATIONAL_DIVISIONS_DATA,
  findGulfCountry,
  findInternationalDivision,
  normalizeDynamicTrackGrades,
  sortGradesDescending
} from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../../core/services/public-discovery.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import {
  ADMIN_GULF_COUNTRIES,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';

export interface GradeModalState {
  isOpen: boolean;
  mode: 'add' | 'edit';
  trackCode: CurriculumCode;
  selectedCanonicalCode: string;
  originalCode: string;
  code: string;
  titleAr: string;
  titleEn: string;
}

export interface TitleEditModalState {
  isOpen: boolean;
  type: 'track' | 'division' | 'stage';
  trackCode: CurriculumCode;
  divisionCode?: string;
  stageCode?: string;
  titleAr: string;
  titleEn: string;
  labelAr: string;
  labelEn: string;
}

export interface CurriculumGradesCallbacks {
  onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  onConfirm: (
    title: string,
    message: string,
    action: () => void,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
  onGradeAutoSelect: (gradeCode: string) => void;
}

function swapAdjacent<T>(arr: readonly T[], idx: number, delta: -1 | 1): T[] | null {
  const targetIdx = idx + delta;
  if (idx < 0 || targetIdx < 0 || idx >= arr.length || targetIdx >= arr.length) return null;
  const copy = [...arr];
  const temp = copy[idx]!;
  copy[idx] = copy[targetIdx]!;
  copy[targetIdx] = temp;
  return copy;
}

@Injectable()
export class CurriculumGradesStore {
  readonly langService = inject(LangService);
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly viewTransition = inject(ViewTransitionService);
  private callbacks: CurriculumGradesCallbacks | null = null;

  readonly canonicalCurriculumTree = CANONICAL_CURRICULUM_TREE;
  readonly intlDivisionsData = INTERNATIONAL_DIVISIONS_DATA;
  readonly GULF_COUNTRIES = ADMIN_GULF_COUNTRIES.map((c) => ({ ...c, flag: '' }));

  // Core Grades State
  readonly activeGrades = signal<string[]>(['SEC_3']);
  readonly isGradesModalOpen = signal<boolean>(false);
  readonly isSavingActiveGrades = signal<boolean>(false);
  readonly isGradesOverviewExpanded = signal<boolean>(false);

  // Scoped country/division selectors
  readonly selectedGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly modalGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly modalAddGradeCountry = signal<AdminGulfCountryCode>('SA');
  readonly overviewGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly selectedIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly modalIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly modalAddGradeIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly overviewIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly expandedOverviewTracks = signal<Record<string, boolean>>({});

  readonly allCurriculaTracks = signal<ICurriculumTrack[]>(
    CANONICAL_CURRICULUM_TREE.map((c) => ({
      code: c.code as CurriculumCode,
      nameAr: c.titleAr,
      nameEn: c.titleEn,
      divisions:
        c.code === 'INTERNATIONAL'
          ? INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
              code: d.code,
              nameAr: d.nameAr,
              nameEn: d.nameEn,
              iconName: d.iconName,
              stages: d.stages.map((s) => ({
                code: s.code,
                nameAr: s.nameAr,
                nameEn: s.nameEn,
                gradeCodes: [...s.gradeCodes]
              }))
            }))
          : undefined,
      grades: sortGradesDescending(
        c.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }))
      )
    }))
  );

  readonly titleEditModal = signal<TitleEditModalState>({
    isOpen: false,
    type: 'division',
    trackCode: 'INTERNATIONAL',
    divisionCode: '',
    stageCode: '',
    titleAr: '',
    titleEn: '',
    labelAr: '',
    labelEn: ''
  });

  readonly gradeModal = signal<GradeModalState>({
    isOpen: false,
    mode: 'add',
    trackCode: 'EGYPTIAN',
    selectedCanonicalCode: '',
    originalCode: '',
    code: '',
    titleAr: '',
    titleEn: ''
  });

  readonly canonicalGradesForModal = computed(() => {
    const trackCode = this.gradeModal().trackCode;
    if (trackCode === 'GULF') {
      return findGulfCountry(this.modalAddGradeCountry())?.grades || [];
    }
    if (trackCode === 'INTERNATIONAL') {
      return findInternationalDivision(this.modalAddGradeIntlDivision())?.grades || [];
    }
    return this.canonicalCurriculumTree.find((c) => c.code === trackCode)?.grades || [];
  });

  bindCallbacks(cb: CurriculumGradesCallbacks): void {
    this.callbacks = cb;
  }

  // =========================================================================
  // Overview & Visibility Helpers
  // =========================================================================

  toggleOverviewTrack(trackCode: string): void {
    this.viewTransition.run(() => {
      this.expandedOverviewTracks.update((prev) => ({ ...prev, [trackCode]: !prev[trackCode] }));
    });
  }

  isOverviewTrackExpanded(trackCode: string): boolean {
    return !!this.expandedOverviewTracks()[trackCode];
  }

  getActiveGradesCountForList(grades: IGradeOption[]): number {
    const activeSet = new Set(this.activeGrades());
    return grades.filter((g) => activeSet.has(g.code)).length;
  }

  isGradeActive(gradeCode: string): boolean {
    return this.activeGrades().includes(gradeCode);
  }

  toggleGrade(gradeCode: string): void {
    this.activeGrades.update((cur) =>
      cur.includes(gradeCode) ? cur.filter((g) => g !== gradeCode) : [...cur, gradeCode]
    );
  }

  openGradesModal(): void {
    this.viewTransition.run(() => {
      this.modalGulfCountry.set(this.selectedGulfCountry());
      this.isGradesModalOpen.set(true);
    });
  }

  closeGradesModal(): void {
    this.viewTransition.run(() => {
      this.isGradesModalOpen.set(false);
    });
  }

  toggleGradesOverview(): void {
    this.isGradesOverviewExpanded.update((v) => !v);
  }

  // =========================================================================
  // Curriculum / Gulf / International Selectors & Resolvers
  // =========================================================================

  selectGulfCountry(code: AdminGulfCountryCode, currentSelectedGrade: string): void {
    this.selectedGulfCountry.set(code);
    const countryData = findGulfCountry(code);
    if (countryData?.grades.length) {
      if (!countryData.grades.some((g) => g.code === currentSelectedGrade)) {
        this.callbacks?.onGradeAutoSelect(countryData.grades[0].code);
      }
    }
  }

  selectModalGulfCountry(code: AdminGulfCountryCode): void {
    this.modalGulfCountry.set(code);
  }

  selectModalIntlDivision(code: string): void {
    if (code === 'AMERICAN_CURRICULUM' || code === 'BRITISH_CURRICULUM') {
      this.modalIntlDivision.set(code);
    }
  }

  selectIntlDivision(code: AdminIntlDivisionCode): void {
    this.selectedIntlDivision.set(code);
    const stages = this.getIntlStagesForSelectedDivision();
    if (stages.length > 0) {
      const grades = this.getGradesForIntlStageInDivision(stages[0]);
      if (grades.length > 0) {
        this.callbacks?.onGradeAutoSelect(grades[0].code);
      }
    }
  }

  getDivisionIcon(name?: string, code?: string): AppIconName {
    if (name === 'award' || name === 'graduation-cap' || name === 'book-open' || name === 'globe') {
      return name;
    }
    if (code === 'AMERICAN_CURRICULUM') return 'award';
    if (code === 'BRITISH_CURRICULUM') return 'graduation-cap';
    return 'book-open';
  }

  getCurriculumTrackName(code: CurriculumCode): string {
    const track = this.allCurriculaTracks().find((t) => t.code === code);
    if (code === 'INTERNATIONAL') {
      const isLegacy = !track?.nameAr || track.nameAr.includes('البريطانية');
      if (this.langService.isArabic()) {
        return !isLegacy ? track!.nameAr : 'المناهج الدولية';
      }
      return !isLegacy && track?.nameEn ? track.nameEn : 'International Curriculum';
    }
    return this.langService.isArabic()
      ? track?.nameAr || code
      : track?.nameEn || track?.nameAr || code;
  }

  getIntlDivisions(): {
    code: AdminIntlDivisionCode;
    nameAr: string;
    nameEn: string;
    iconName?: string;
    flag: string;
  }[] {
    const track = this.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
    const configured = track?.divisions || [];
    return [
      {
        code: 'AMERICAN_CURRICULUM',
        nameAr: configured.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameAr || 'المنهج الأمريكي',
        nameEn: configured.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameEn || 'American Curriculum',
        iconName: 'award',
        flag: ''
      },
      {
        code: 'BRITISH_CURRICULUM',
        nameAr: configured.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameAr || 'المنهج البريطاني',
        nameEn: configured.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameEn || 'British Curriculum',
        iconName: 'graduation-cap',
        flag: ''
      }
    ];
  }

  getIntlStagesForSelectedDivision(): {
    code: string;
    nameAr: string;
    nameEn: string;
    gradeCodes: readonly string[];
  }[] {
    const divCode = this.selectedIntlDivision();
    const track = this.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
    const configuredDiv = track?.divisions?.find((d) => d.code === divCode);
    const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === divCode);
    if (!canonDiv) return [];
    return canonDiv.stages.map((s) => {
      const cfgStage = configuredDiv?.stages?.find((cs) => cs.code === s.code);
      return {
        code: s.code,
        nameAr: cfgStage?.nameAr || s.nameAr,
        nameEn: cfgStage?.nameEn || s.nameEn,
        gradeCodes: s.gradeCodes
      };
    });
  }

  getGradesForIntlStageInDivision(stage: { gradeCodes: readonly string[] }): IGradeOption[] {
    const track = this.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
    if (!track) return [];
    return stage.gradeCodes
      .map((code) => track.grades.find((g) => g.code === code))
      .filter((g): g is IGradeOption => Boolean(g));
  }

  getGradeOptionsForCurriculum(curr: CurriculumCode): IGradeOption[] {
    const track = this.allCurriculaTracks().find((t) => t.code === curr);
    if (curr === 'GULF') {
      const countryData = findGulfCountry(this.selectedGulfCountry());
      if (countryData) {
        const canonical = countryData.grades.map((g) => ({
          code: g.code,
          titleAr: g.titleAr,
          titleEn: g.titleEn,
          isCustom: false
        }));
        const custom = (track?.grades || []).filter(
          (g) => g.isCustom && (!g.countryCode || g.countryCode === countryData.code)
        );
        return [...canonical, ...custom];
      }
    }
    if (curr === 'INTERNATIONAL') {
      const divData = findInternationalDivision(this.selectedIntlDivision());
      if (divData) {
        const divGradeCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
        const custom = (track?.grades || []).filter(
          (g) => g.isCustom && (!g.divisionCode || g.divisionCode === this.selectedIntlDivision())
        );
        if (track) {
          const filtered = track.grades.filter((g) => divGradeCodes.has(g.code));
          if (filtered.length > 0) return [...filtered, ...custom];
        }
        return [
          ...divData.grades.map((g) => ({
            code: g.code,
            titleAr: g.titleAr,
            titleEn: g.titleEn,
            isCustom: false
          })),
          ...custom
        ];
      }
    }
    return track ? track.grades : [];
  }

  getDisplayedGradesForTrack(track: ICurriculumTrack): IGradeOption[] {
    if (track.code === 'GULF') {
      const countryData = findGulfCountry(this.modalGulfCountry());
      if (countryData) {
        return track.grades
          .filter((g) => !g.isCustom || !g.countryCode || g.countryCode === countryData.code)
          .map((g) => {
            if (g.isCustom) return g;
            const cg = countryData.grades.find((item) => item.code === g.code);
            return {
              ...g,
              code: g.code,
              titleAr: cg ? cg.titleAr : g.titleAr,
              titleEn: cg ? cg.titleEn || cg.titleAr : g.titleEn || g.titleAr,
              order: g.order,
              isCustom: false
            };
          });
      }
    }
    return track.grades;
  }

  getOverviewGradesForTrack(track: ICurriculumTrack): IGradeOption[] {
    if (track.code === 'GULF') {
      const countryData = findGulfCountry(this.overviewGulfCountry());
      if (countryData) {
        const countryCodes = new Set(countryData.grades.map((cg) => cg.code));
        return track.grades
          .filter(
            (g) =>
              countryCodes.has(g.code) ||
              (g.isCustom && (!g.countryCode || g.countryCode === countryData.code))
          )
          .map((g) => {
            const cg = countryData.grades.find((item) => item.code === g.code);
            return {
              ...g,
              code: g.code,
              titleAr: cg ? cg.titleAr : g.titleAr,
              titleEn: cg ? cg.titleEn || cg.titleAr : g.titleEn || g.titleAr,
              order: g.order,
              isCustom: g.isCustom
            };
          });
      }
    }
    if (track.code === 'INTERNATIONAL') {
      const divData = findInternationalDivision(this.overviewIntlDivision());
      if (divData) {
        const divCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
        return track.grades.filter(
          (g) =>
            divCodes.has(g.code) ||
            (g.isCustom && (!g.divisionCode || g.divisionCode === this.overviewIntlDivision()))
        );
      }
    }
    return track.grades;
  }

  getGulfStagesForModal(track?: ICurriculumTrack): ICurriculumStage[] {
    const t = track || this.allCurriculaTracks().find((x) => x.code === 'GULF');
    const countryCode = this.modalGulfCountry();
    const configuredDiv = t?.divisions?.find((d) => d.code === countryCode);
    if (configuredDiv?.stages?.length) return configuredDiv.stages;
    const country = findGulfCountry(countryCode);
    return (country?.stages || []).map((s, idx) => ({
      code: s.code,
      nameAr: s.nameAr,
      nameEn: s.nameEn,
      gradeCodes: [...s.gradeCodes],
      order: idx + 1
    }));
  }

  getGradesForGulfStage(stage: { gradeCodes?: readonly string[] }, track: ICurriculumTrack): IGradeOption[] {
    const displayed = this.getDisplayedGradesForTrack(track);
    const codes = stage.gradeCodes || [];
    return displayed.filter((g) => codes.includes(g.code));
  }

  getOtherGulfGrades(track: ICurriculumTrack): IGradeOption[] {
    const country = findGulfCountry(this.modalGulfCountry());
    if (!country) return [];
    const stageCodes = new Set(country.stages.flatMap((s) => s.gradeCodes));
    return this.getDisplayedGradesForTrack(track).filter((g) => {
      if (stageCodes.has(g.code)) return false;
      if (g.countryCode && g.countryCode !== country.code) return false;
      return true;
    });
  }

  getGulfStagesForAddModal(): readonly IGulfStageDefinition[] {
    return findGulfCountry(this.modalAddGradeCountry())?.stages || [];
  }

  getGradesForStageInAddModal(stage: IGulfStageDefinition): readonly IGradeLevelMeta[] {
    const country = findGulfCountry(this.modalAddGradeCountry());
    return country ? country.grades.filter((g) => stage.gradeCodes.includes(g.code)) : [];
  }

  getIntlDivisionsForModal(track: ICurriculumTrack): ICurriculumDivision[] {
    if (track.divisions?.length) return track.divisions;
    return INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      iconName: d.iconName,
      stages: d.stages.map((s, idx) => ({
        code: s.code,
        nameAr: s.nameAr,
        nameEn: s.nameEn,
        gradeCodes: [...s.gradeCodes],
        order: idx + 1
      }))
    }));
  }

  getStagesForModalIntlDivision(track: ICurriculumTrack): ICurriculumStage[] {
    const divs = this.getIntlDivisionsForModal(track);
    const div = divs.find((d) => d.code === this.modalIntlDivision()) || divs[0];
    return div?.stages || [];
  }

  getGradesForIntlStage(stage: ICurriculumStage, track: ICurriculumTrack): IGradeOption[] {
    if (!stage) return [];
    const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === this.modalIntlDivision());
    const canonStage = canonDiv?.stages.find((s) => s.code === stage.code);
    const targetCodes = stage.gradeCodes?.length ? stage.gradeCodes : canonStage?.gradeCodes || [];
    return targetCodes
      .map((code) => track.grades.find((g) => g.code === code))
      .filter((g): g is IGradeOption => Boolean(g));
  }

  getOtherIntlGrades(track: ICurriculumTrack): IGradeOption[] {
    const activeDivCode = this.modalIntlDivision();
    const allStageCodes = new Set(
      INTERNATIONAL_DIVISIONS_DATA.flatMap((d) => d.stages.flatMap((s) => s.gradeCodes))
    );
    return track.grades.filter((g) => {
      if (allStageCodes.has(g.code)) return false;
      if (g.divisionCode && g.divisionCode !== activeDivCode) return false;
      return true;
    });
  }

  getIntlDivisionsForAddModal(): ICurriculumDivision[] {
    const track = this.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
    return track ? this.getIntlDivisionsForModal(track) : [];
  }

  getGradeCodesForIntlStage(divCode: string, stageCode: string): readonly string[] {
    const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === divCode);
    return canonDiv?.stages.find((s) => s.code === stageCode)?.gradeCodes || [];
  }

  getCanonicalGradeMeta(code: string): IGradeLevelMeta | undefined {
    return CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'INTERNATIONAL')?.grades.find(
      (g) => g.code === code
    );
  }

  formatGradeDisplay(code: string, titleEn?: string): string {
    if (titleEn?.trim()) return titleEn.trim();
    for (const track of this.canonicalCurriculumTree) {
      const match = track.grades.find((g) => g.code === code);
      if (match) return match.titleEn || match.titleAr;
    }
    for (const country of GULF_COUNTRIES_DATA) {
      const match = country.grades.find((g) => g.code === code);
      if (match) return match.titleEn || match.titleAr;
    }
    return (code || '').replace(/_/g, ' ');
  }

  // =========================================================================
  // Title Edit Modal (Track / Division / Stage)
  // =========================================================================

  openEditTrackName(trackCode: CurriculumCode): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    this.titleEditModal.set({
      isOpen: true,
      type: 'track',
      trackCode,
      titleAr: track?.nameAr || '',
      titleEn: track?.nameEn || '',
      labelAr: 'تعديل اسم القسم الدراسي',
      labelEn: 'Edit Curriculum Track Title'
    });
  }

  openEditDivisionName(trackCode: CurriculumCode, divisionCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const div = track ? this.getIntlDivisionsForModal(track).find((d) => d.code === divisionCode) : undefined;
    this.titleEditModal.set({
      isOpen: true,
      type: 'division',
      trackCode,
      divisionCode,
      titleAr: div?.nameAr || '',
      titleEn: div?.nameEn || '',
      labelAr: 'تعديل اسم المسار الدولي',
      labelEn: 'Edit International Division Title'
    });
  }

  openEditStageName(trackCode: CurriculumCode, divisionCode: string, stageCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const div = track ? this.getIntlDivisionsForModal(track).find((d) => d.code === divisionCode) : undefined;
    const stage = div?.stages?.find((s) => s.code === stageCode);
    this.titleEditModal.set({
      isOpen: true,
      type: 'stage',
      trackCode,
      divisionCode,
      stageCode,
      titleAr: stage?.nameAr || '',
      titleEn: stage?.nameEn || '',
      labelAr: 'تعديل اسم المرحلة الدراسية',
      labelEn: 'Edit Academic Stage Title'
    });
  }

  saveTitleEditModal(): void {
    const modal = this.titleEditModal();
    const cleanAr = modal.titleAr.trim();
    const cleanEn = modal.titleEn.trim();
    if (!cleanAr) {
      this.callbacks?.onToast({ text: 'يرجى إدخال الاسم بالعربية', type: 'error' });
      return;
    }

    this.allCurriculaTracks.update((tracks) =>
      tracks.map((track) => {
        if (track.code !== modal.trackCode) return track;
        if (modal.type === 'track') {
          return { ...track, nameAr: cleanAr, nameEn: cleanEn || cleanAr };
        }
        const updatedDivs = this.getIntlDivisionsForModal(track).map((div) => {
          if (div.code !== modal.divisionCode) return div;
          if (modal.type === 'division') {
            return { ...div, nameAr: cleanAr, nameEn: cleanEn || cleanAr };
          }
          return {
            ...div,
            stages: (div.stages || []).map((st) =>
              st.code === modal.stageCode ? { ...st, nameAr: cleanAr, nameEn: cleanEn || cleanAr } : st
            )
          };
        });
        return { ...track, divisions: updatedDivs };
      })
    );

    this.closeTitleEditModal();
    this.executeSaveActiveGrades('تم حفظ الاسم بنجاح', false);
  }

  closeTitleEditModal(): void {
    this.titleEditModal.update((s) => ({ ...s, isOpen: false }));
  }

  // =========================================================================
  // Add / Edit / Delete Grade
  // =========================================================================

  isGradeInCurrentTrack(gradeCode: string): boolean {
    const track = this.allCurriculaTracks().find((t) => t.code === this.gradeModal().trackCode);
    return Boolean(track?.grades.some((g) => g.code === gradeCode));
  }

  openAddGrade(trackCode: CurriculumCode): void {
    if (trackCode === 'GULF') this.modalAddGradeCountry.set(this.modalGulfCountry());
    const firstGrade = this.resolveFirstCanonicalGrade(trackCode);
    this.gradeModal.set({
      isOpen: true,
      mode: 'add',
      trackCode,
      selectedCanonicalCode: firstGrade?.code || '',
      originalCode: '',
      code: firstGrade?.code || '',
      titleAr: firstGrade?.titleAr || '',
      titleEn: firstGrade?.titleEn || ''
    });
  }

  openEditGrade(trackCode: CurriculumCode, grade: IGradeOption): void {
    if (trackCode === 'GULF') this.modalAddGradeCountry.set(this.modalGulfCountry());
    this.gradeModal.set({
      isOpen: true,
      mode: 'edit',
      trackCode,
      selectedCanonicalCode: grade.code,
      originalCode: grade.code,
      code: grade.code,
      titleAr: grade.titleAr,
      titleEn: grade.titleEn || ''
    });
  }

  onModalCurriculumChange(curr: CurriculumCode): void {
    const firstGrade = this.resolveFirstCanonicalGrade(curr);
    this.gradeModal.update((s) => ({
      ...s,
      trackCode: curr,
      selectedCanonicalCode: firstGrade?.code || '',
      code: firstGrade?.code || '',
      titleAr: firstGrade?.titleAr || '',
      titleEn: firstGrade?.titleEn || ''
    }));
  }

  onModalAddGradeCountryChange(countryCode: AdminGulfCountryCode): void {
    this.modalAddGradeCountry.set(countryCode);
    const firstGrade = findGulfCountry(countryCode)?.grades[0];
    if (firstGrade) {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: firstGrade.code,
        code: firstGrade.code,
        titleAr: firstGrade.titleAr,
        titleEn: firstGrade.titleEn || ''
      }));
    }
  }

  onModalAddGradeIntlDivisionChange(divCode: AdminIntlDivisionCode): void {
    this.modalAddGradeIntlDivision.set(divCode);
    const firstGrade = findInternationalDivision(divCode)?.grades[0];
    if (firstGrade) {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: firstGrade.code,
        code: firstGrade.code,
        titleAr: firstGrade.titleAr,
        titleEn: firstGrade.titleEn || ''
      }));
    }
  }

  onModalGradeChange(gradeCode: string): void {
    if (gradeCode === '__CUSTOM__') {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: '__CUSTOM__',
        code: 'GRADE_CUSTOM',
        titleAr: this.langService.isArabic() ? 'صف دراسي مخصص' : 'Custom Grade',
        titleEn: 'Custom Grade'
      }));
      return;
    }
    const grade =
      this.gradeModal().trackCode === 'GULF'
        ? findGulfCountry(this.modalAddGradeCountry())?.grades.find((g) => g.code === gradeCode)
        : this.canonicalCurriculumTree
            .find((c) => c.code === this.gradeModal().trackCode)
            ?.grades.find((g) => g.code === gradeCode);
    if (grade) {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: grade.code,
        code: grade.code,
        titleAr: grade.titleAr,
        titleEn: grade.titleEn || grade.code
      }));
    }
  }

  onCustomGradeCodeChange(val: string): void {
    const clean = (val || '').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
    this.gradeModal.update((s) => ({ ...s, code: clean }));
  }

  closeGradeModal(): void {
    this.gradeModal.update((s) => ({ ...s, isOpen: false }));
  }

  saveGradeModal(): void {
    const gm = this.gradeModal();
    const cleanCode = gm.code.trim().toUpperCase();
    const cleanTitleAr = gm.titleAr.trim();
    const cleanTitleEn = gm.titleEn.trim() || cleanCode;

    if (!cleanCode || !cleanTitleAr) {
      this.callbacks?.onToast({ text: 'أدخل كود الصف واسمه بالعربية', type: 'error' });
      return;
    }

    const isGulf = gm.trackCode === 'GULF';
    const isIntl = gm.trackCode === 'INTERNATIONAL';
    const existingTrack = this.allCurriculaTracks().find((t) => t.code === gm.trackCode);
    const existingGrade = existingTrack?.grades.find(
      (g) => g.code === (gm.mode === 'edit' ? gm.originalCode : cleanCode)
    );
    const maxOrder =
      existingTrack?.grades.reduce(
        (max, g, idx) => Math.max(max, typeof g.order === 'number' ? g.order : idx + 1),
        0
      ) || 0;

    const newGrade: IGradeOption = {
      code: cleanCode,
      titleAr: cleanTitleAr,
      titleEn: cleanTitleEn,
      isCustom: true,
      order: existingGrade?.order ?? maxOrder + 1,
      countryCode: isGulf ? existingGrade?.countryCode || this.modalAddGradeCountry() : undefined,
      divisionCode: isIntl ? existingGrade?.divisionCode || this.modalAddGradeIntlDivision() : undefined,
      stageCode: existingGrade?.stageCode || 'OTHER',
      stageAr: existingGrade?.stageAr || (isIntl ? 'صفوف دراسية دولية أخرى' : 'صفوف دراسية أخرى'),
      stageEn: existingGrade?.stageEn || (isIntl ? 'Other International Grade Levels' : 'Other Grade Levels'),
      shortLabelAr: existingGrade?.shortLabelAr || cleanTitleAr,
      shortLabelEn: existingGrade?.shortLabelEn || cleanTitleEn
    };

    let updatedExisting = false;
    this.allCurriculaTracks.update((tracks) =>
      tracks.map((track) => {
        if (track.code !== gm.trackCode) return track;
        if (gm.mode === 'add') {
          const existingIdx = track.grades.findIndex((g) => g.code === newGrade.code);
          if (existingIdx >= 0) {
            updatedExisting = true;
            const nextGrades = [...track.grades];
            nextGrades[existingIdx] = newGrade;
            return { ...track, grades: normalizeDynamicTrackGrades(nextGrades) };
          }
          return { ...track, grades: normalizeDynamicTrackGrades([...track.grades, newGrade]) };
        }
        return {
          ...track,
          grades: normalizeDynamicTrackGrades(
            track.grades.map((g) => (g.code === gm.originalCode ? newGrade : g))
          )
        };
      })
    );

    if (gm.mode === 'add') {
      this.activeGrades.update((cur) => (cur.includes(newGrade.code) ? cur : [...cur, newGrade.code]));
    } else if (gm.originalCode !== newGrade.code) {
      this.activeGrades.update((cur) =>
        cur.map((c) => (c === gm.originalCode ? newGrade.code : c))
      );
    }

    this.closeGradeModal();
    this.executeSaveActiveGrades(
      gm.mode === 'add'
        ? updatedExisting
          ? 'تم تحديث الصف'
          : 'تمت إضافة الصف'
        : 'تم تعديل الصف',
      false
    );
  }

  deleteGrade(trackCode: CurriculumCode, gradeCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const gradeTitle = track?.grades.find((g) => g.code === gradeCode)?.titleAr || gradeCode;

    this.callbacks?.onConfirm(
      'حذف الصف',
      `حذف "${gradeTitle}" نهائياً؟`,
      () => {
        this.allCurriculaTracks.update((tracks) =>
          tracks.map((t) =>
            t.code === trackCode ? { ...t, grades: t.grades.filter((g) => g.code !== gradeCode) } : t
          )
        );
        this.activeGrades.update((cur) => cur.filter((c) => c !== gradeCode));
        this.executeSaveActiveGrades(`تم حذف "${gradeTitle}"`, false);
      },
      true,
      'حذف',
      'إلغاء'
    );
  }

  // =========================================================================
  // Reordering (Grades, International Stages, Gulf Stages) via swapAdjacent
  // =========================================================================

  isFirstGrade(trackCode: CurriculumCode, gradeCode: string, viewGrades?: IGradeOption[]): boolean {
    const list = viewGrades || this.allCurriculaTracks().find((t) => t.code === trackCode)?.grades || [];
    return list.findIndex((g) => g.code === gradeCode) <= 0;
  }

  isLastGrade(trackCode: CurriculumCode, gradeCode: string, viewGrades?: IGradeOption[]): boolean {
    const list = viewGrades || this.allCurriculaTracks().find((t) => t.code === trackCode)?.grades || [];
    const idx = list.findIndex((g) => g.code === gradeCode);
    return idx < 0 || idx >= list.length - 1;
  }

  moveGrade(
    trackCode: CurriculumCode,
    gradeCode: string,
    delta: -1 | 1,
    event?: Event,
    viewGrades?: IGradeOption[]
  ): void {
    event?.stopPropagation();
    event?.preventDefault();
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    if (!track) return;

    const list = viewGrades || track.grades;
    const viewIdx = list.findIndex((g) => g.code === gradeCode);
    const neighbor = list[viewIdx + delta];
    if (viewIdx < 0 || !neighbor) return;

    const gradesCopy = [...track.grades];
    const fromIdx = gradesCopy.findIndex((g) => g.code === gradeCode);
    const toIdx = gradesCopy.findIndex((g) => g.code === neighbor.code);
    if (fromIdx < 0 || toIdx < 0) return;

    const tmp = gradesCopy[fromIdx]!;
    gradesCopy[fromIdx] = gradesCopy[toIdx]!;
    gradesCopy[toIdx] = tmp;
    const reindexedGrades = gradesCopy.map((g, i) => ({ ...g, order: i + 1 }));

    const swapInStages = (stages: ICurriculumStage[] = []) =>
      stages.map((s) => {
        if (!s.gradeCodes?.includes(gradeCode) || !s.gradeCodes.includes(neighbor.code)) return s;
        const codes = [...s.gradeCodes];
        const i1 = codes.indexOf(gradeCode);
        const i2 = codes.indexOf(neighbor.code);
        const t = codes[i1]!;
        codes[i1] = codes[i2]!;
        codes[i2] = t;
        return { ...s, gradeCodes: codes };
      });

    let updatedDivs = track.divisions;
    if (trackCode === 'INTERNATIONAL') {
      updatedDivs = this.getIntlDivisionsForModal(track).map((d) => ({
        ...d,
        stages: swapInStages(d.stages)
      }));
    } else if (trackCode === 'GULF') {
      const countryCode = this.modalGulfCountry();
      const updatedStages = swapInStages(this.getGulfStagesForModal(track));
      const existing = track.divisions || [];
      updatedDivs = existing.some((d) => d.code === countryCode)
        ? existing.map((d) => (d.code === countryCode ? { ...d, stages: updatedStages } : d))
        : [...existing, { code: countryCode, nameAr: countryCode, stages: updatedStages }];
    }

    this.allCurriculaTracks.update((tracks) =>
      tracks.map((t) =>
        t.code === trackCode ? { ...t, grades: reindexedGrades, divisions: updatedDivs || t.divisions } : t
      )
    );
    this.executeSaveActiveGrades(
      this.langService.isArabic() ? 'تم تحديث ترتيب الصفوف بنجاح' : 'Grades order updated successfully',
      false
    );
  }

  moveStage(trackCode: CurriculumCode, divisionCode: string, stageCode: string, delta: -1 | 1): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    if (!track) return;
    const currentDivs = this.getIntlDivisionsForModal(track);
    const div = currentDivs.find((d) => d.code === divisionCode);
    if (!div?.stages || div.stages.length <= 1) return;

    const idx = div.stages.findIndex((s) => s.code === stageCode);
    const swapped = swapAdjacent(div.stages, idx, delta);
    if (!swapped) return;

    const reindexed = swapped.map((s, i) => ({ ...s, order: i + 1 }));
    const updatedDivs = currentDivs.map((d) =>
      d.code === divisionCode ? { ...d, stages: reindexed } : d
    );
    this.allCurriculaTracks.update((tracks) =>
      tracks.map((t) => (t.code === trackCode ? { ...t, divisions: updatedDivs } : t))
    );
    this.executeSaveActiveGrades(
      this.langService.isArabic() ? 'تم تحديث ترتيب المراحل بنجاح' : 'Stages order updated successfully',
      false
    );
  }

  moveGulfStage(trackCode: CurriculumCode, countryCode: string, stageCode: string, delta: -1 | 1): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    if (!track) return;
    const currentStages = this.getGulfStagesForModal(track);
    const idx = currentStages.findIndex((s) => s.code === stageCode);
    const swapped = swapAdjacent(currentStages, idx, delta);
    if (!swapped) return;

    const reindexed = swapped.map((s, i) => ({ ...s, order: i + 1 }));
    const existing = track.divisions || [];
    const updatedDivs = existing.some((d) => d.code === countryCode)
      ? existing.map((d) => (d.code === countryCode ? { ...d, stages: reindexed } : d))
      : [...existing, { code: countryCode, nameAr: countryCode, stages: reindexed }];

    this.allCurriculaTracks.update((tracks) =>
      tracks.map((t) => (t.code === trackCode ? { ...t, divisions: updatedDivs } : t))
    );
    this.executeSaveActiveGrades(
      this.langService.isArabic()
        ? 'تم تحديث ترتيب المراحل الدراسية بنجاح'
        : 'Stages order updated successfully',
      false
    );
  }

  // =========================================================================
  // Persistence (Active Grades API)
  // =========================================================================

  loadActiveGrades(): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/public/active-grades').subscribe({
      next: (res) => {
        if (Array.isArray(res?.data?.activeGrades)) {
          this.activeGrades.set(res.data.activeGrades);
        }
        if (Array.isArray(res?.data?.curriculaTracks) && res.data.curriculaTracks.length > 0) {
          const canonical = this.canonicalCurriculumTree;
          const formatted: ICurriculumTrack[] = res.data.curriculaTracks.map((t: any) => {
            const node = canonical.find((c) => c.code === t.code);
            let divisions = t.divisions;
            let nameAr = t.nameAr || node?.titleAr || t.code;
            let nameEn = t.nameEn || node?.titleEn || t.nameAr;
            let grades = t.grades || [];
            if (t.code === 'INTERNATIONAL') {
              if (!t.nameAr || t.nameAr.includes('البريطانية')) {
                nameAr = 'المناهج الدولية';
                nameEn = 'International Curriculum';
              }
              if (!divisions?.length) {
                divisions = INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
                  code: d.code,
                  nameAr: d.nameAr,
                  nameEn: d.nameEn,
                  iconName: d.iconName,
                  stages: d.stages.map((s) => ({ code: s.code, nameAr: s.nameAr, nameEn: s.nameEn }))
                }));
              }
              if (!grades || grades.length <= 4) {
                const intlNode = canonical.find((c) => c.code === 'INTERNATIONAL');
                grades = intlNode?.grades
                  ? intlNode.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }))
                  : grades;
              }
            }
            return {
              code: t.code,
              nameAr,
              nameEn,
              divisions,
              grades: normalizeDynamicTrackGrades(grades)
            };
          });
          this.allCurriculaTracks.set(formatted);
        }
      }
    });
  }

  confirmSectionChanges(trackCode: CurriculumCode): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    this.callbacks?.onConfirm(
      'حفظ تعديلات القسم',
      `حفظ وتطبيق تعديلات "${track?.nameAr}"؟`,
      () => this.executeSaveActiveGrades(`تم حفظ قسم "${track?.nameAr}"`, true),
      false,
      'حفظ',
      'تراجع'
    );
  }

  saveActiveGrades(): void {
    this.callbacks?.onConfirm(
      'حفظ الصفوف والمناهج',
      'حفظ كافة الصفوف والمناهج المفعلة؟',
      () => this.executeSaveActiveGrades('تم حفظ الصفوف والمناهج', true),
      false,
      'حفظ',
      'تراجع'
    );
  }

  executeSaveActiveGrades(successMessage: string, closeModal = true): void {
    this.isSavingActiveGrades.set(true);
    this.http
      .put<{ success: boolean; data: any }>('/api/v1/admin/cms-config/active-grades', {
        activeGrades: this.activeGrades(),
        curriculaTracks: this.allCurriculaTracks()
      })
      .subscribe({
        next: () => {
          this.isSavingActiveGrades.set(false);
          if (closeModal) this.isGradesModalOpen.set(false);
          this.discoveryService.syncActiveGradesAndTracks(
            this.activeGrades(),
            this.allCurriculaTracks() as any
          );
          this.callbacks?.onToast({ text: successMessage, type: 'success' });
        },
        error: (err) => {
          this.isSavingActiveGrades.set(false);
          this.callbacks?.onToast({ text: err?.error?.message || 'تعذر الحفظ.', type: 'error' });
        }
      });
  }

  private resolveFirstCanonicalGrade(
    curr: CurriculumCode
  ): { code: string; titleAr: string; titleEn?: string } | undefined {
    if (curr === 'GULF') return findGulfCountry(this.modalAddGradeCountry())?.grades[0];
    if (curr === 'INTERNATIONAL') {
      return findInternationalDivision(this.modalAddGradeIntlDivision())?.grades[0];
    }
    return this.canonicalCurriculumTree.find((c) => c.code === curr)?.grades[0];
  }
}
