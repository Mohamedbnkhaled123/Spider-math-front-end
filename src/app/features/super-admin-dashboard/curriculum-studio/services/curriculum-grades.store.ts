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
  IGradeLevelMeta,
  IGulfStageDefinition,
  INTERNATIONAL_DIVISIONS_DATA,
  findGulfCountry,
  findInternationalDivision
} from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../../core/services/public-discovery.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import {
  ADMIN_GULF_COUNTRIES,
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  isCanonicalGulfGradeCode
} from '../../shared/admin-curriculum-catalog.service';
import {
  applyMoveGradeToTracks,
  applyMoveGulfStageToTracks,
  applyMoveIntlStageToTracks,
  buildInitialCurriculaTracks,
  formatGradeDisplayLabel,
  normalizeApiCurriculaTracks,
  resolveCanonicalGradeMeta,
  resolveCurriculumTrackName,
  resolveDisplayedGradesForTrack,
  resolveDivisionIcon,
  resolveFirstCanonicalGrade,
  resolveGradeCodesForIntlStage,
  resolveGradeOptionsForCurriculum,
  resolveGradesForGulfStage,
  resolveGradesForIntlStage,
  resolveGradesForIntlStageInDivision,
  resolveGulfStagesForModal,
  resolveIntlDivisions,
  resolveIntlDivisionsForModal,
  resolveIntlStagesForDivision,
  resolveOtherGulfGrades,
  resolveOtherIntlGrades,
  resolveOverviewGradesForTrack,
  resolveStagesForModalIntlDivision
} from './curriculum-grades-catalog.util';
import {
  applyTitleEditToTracks,
  buildDeleteGradeConfirmCopy,
  buildSavedGradeOption,
  generateUniqueCustomGradeCode,
  resolveCanonicalGradeForSelection,
  upsertGradeInTracks
} from './curriculum-grades-mutations.util';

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
  onGradeDeleted?: (trackCode: CurriculumCode, gradeCode: string, nextGradeCode: string) => void;
}

@Injectable()
export class CurriculumGradesStore {
  readonly langService = inject(LangService);
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly adminCatalog = inject(AdminCurriculumCatalogService);
  private readonly viewTransition = inject(ViewTransitionService);
  private callbacks: CurriculumGradesCallbacks | null = null;

  readonly canonicalCurriculumTree = CANONICAL_CURRICULUM_TREE;
  readonly intlDivisionsData = INTERNATIONAL_DIVISIONS_DATA;
  readonly GULF_COUNTRIES = ADMIN_GULF_COUNTRIES.map((c) => ({ ...c, flag: '' }));

  readonly activeGrades = signal<string[]>(['SEC_3']);
  readonly isGradesModalOpen = signal<boolean>(false);
  readonly isSavingActiveGrades = signal<boolean>(false);
  readonly isGradesOverviewExpanded = signal<boolean>(false);
  readonly selectedGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly modalGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly modalAddGradeCountry = signal<AdminGulfCountryCode>('SA');
  readonly overviewGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly selectedIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly modalIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly modalAddGradeIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly overviewIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly expandedOverviewTracks = signal<Record<string, boolean>>({});
  readonly allCurriculaTracks = signal<ICurriculumTrack[]>(buildInitialCurriculaTracks());

  readonly titleEditModal = signal<TitleEditModalState>({
    isOpen: false, type: 'division', trackCode: 'INTERNATIONAL',
    divisionCode: '', stageCode: '', titleAr: '', titleEn: '', labelAr: '', labelEn: ''
  });
  readonly gradeModal = signal<GradeModalState>({
    isOpen: false, mode: 'add', trackCode: 'EGYPTIAN',
    selectedCanonicalCode: '', originalCode: '', code: '', titleAr: '', titleEn: ''
  });

  readonly canonicalGradesForModal = computed(() => {
    const trackCode = this.gradeModal().trackCode;
    if (trackCode === 'GULF') return findGulfCountry(this.modalAddGradeCountry())?.grades || [];
    if (trackCode === 'INTERNATIONAL') {
      return findInternationalDivision(this.modalAddGradeIntlDivision())?.grades || [];
    }
    return this.canonicalCurriculumTree.find((c) => c.code === trackCode)?.grades || [];
  });

  bindCallbacks(cb: CurriculumGradesCallbacks): void {
    this.callbacks = cb;
  }

  toggleOverviewTrack(trackCode: string): void {
    this.viewTransition.run(() => {
      this.expandedOverviewTracks.update((prev) => ({ ...prev, [trackCode]: !prev[trackCode] }));
    });
  }
  isOverviewTrackExpanded = (trackCode: string): boolean => !!this.expandedOverviewTracks()[trackCode];
  getActiveGradesCountForList(grades: IGradeOption[]): number {
    const activeSet = new Set(this.activeGrades());
    return grades.filter((g) => activeSet.has(g.code)).length;
  }
  isGradeActive = (gradeCode: string): boolean => this.activeGrades().includes(gradeCode);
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
    this.viewTransition.run(() => this.isGradesModalOpen.set(false));
  }
  toggleGradesOverview(): void {
    this.isGradesOverviewExpanded.update((v) => !v);
  }

  selectGulfCountry(code: AdminGulfCountryCode, currentSelectedGrade: string): void {
    this.selectedGulfCountry.set(code);
    const liveGrades = this.getGradeOptionsForCurriculum('GULF');
    if (liveGrades.length && !liveGrades.some((g) => g.code === currentSelectedGrade)) {
      this.callbacks?.onGradeAutoSelect(liveGrades[0].code);
    }
  }
  isCanonicalGulfGrade = (code: string): boolean => isCanonicalGulfGradeCode(code);
  getModalAddGradeCountryLabel(): string {
    const match = this.GULF_COUNTRIES.find((c) => c.code === this.modalAddGradeCountry());
    if (!match) return this.modalAddGradeCountry();
    return this.langService.isArabic() ? match.shortNameAr : match.shortNameEn;
  }
  selectModalGulfCountry = (code: AdminGulfCountryCode) => this.modalGulfCountry.set(code);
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
      if (grades.length > 0) this.callbacks?.onGradeAutoSelect(grades[0].code);
    }
  }

  // Pure Catalog Delegates
  getDivisionIcon = (name?: string, code?: string): AppIconName => resolveDivisionIcon(name, code);
  getCurriculumTrackName = (code: CurriculumCode): string =>
    resolveCurriculumTrackName(this.allCurriculaTracks(), code, this.langService.isArabic());
  getIntlDivisions = () => resolveIntlDivisions(this.allCurriculaTracks());
  getIntlStagesForSelectedDivision = () =>
    resolveIntlStagesForDivision(this.allCurriculaTracks(), this.selectedIntlDivision());
  getGradesForIntlStageInDivision = (stage: { gradeCodes: readonly string[] }): IGradeOption[] =>
    resolveGradesForIntlStageInDivision(this.allCurriculaTracks(), stage);
  getGradeOptionsForCurriculum = (curr: CurriculumCode): IGradeOption[] =>
    resolveGradeOptionsForCurriculum(
      this.allCurriculaTracks(),
      curr,
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    );
  getDisplayedGradesForTrack = (track: ICurriculumTrack): IGradeOption[] =>
    resolveDisplayedGradesForTrack(track, this.modalGulfCountry());
  getOverviewGradesForTrack = (track: ICurriculumTrack): IGradeOption[] =>
    resolveOverviewGradesForTrack(track, this.overviewGulfCountry(), this.overviewIntlDivision());
  getGulfStagesForModal = (track?: ICurriculumTrack): ICurriculumStage[] =>
    resolveGulfStagesForModal(this.allCurriculaTracks(), this.modalGulfCountry(), track);
  getGradesForGulfStage = (stage: { gradeCodes?: readonly string[] }, track: ICurriculumTrack): IGradeOption[] => resolveGradesForGulfStage(stage, track, this.modalGulfCountry());
  getOtherGulfGrades = (track: ICurriculumTrack): IGradeOption[] => resolveOtherGulfGrades(track, this.modalGulfCountry());
  getGulfStagesForAddModal = (): readonly IGulfStageDefinition[] => findGulfCountry(this.modalAddGradeCountry())?.stages || [];
  getGradesForStageInAddModal = (stage: IGulfStageDefinition): readonly IGradeLevelMeta[] => findGulfCountry(this.modalAddGradeCountry())?.grades.filter((g) => stage.gradeCodes.includes(g.code)) || [];
  getIntlDivisionsForModal = (track: ICurriculumTrack): ICurriculumDivision[] => resolveIntlDivisionsForModal(track);
  getStagesForModalIntlDivision = (track: ICurriculumTrack): ICurriculumStage[] => resolveStagesForModalIntlDivision(track, this.modalIntlDivision());
  getGradesForIntlStage = (stage: ICurriculumStage, track: ICurriculumTrack): IGradeOption[] => resolveGradesForIntlStage(stage, track, this.modalIntlDivision());
  getOtherIntlGrades = (track: ICurriculumTrack): IGradeOption[] => resolveOtherIntlGrades(track, this.modalIntlDivision());
  getIntlDivisionsForAddModal = (): ICurriculumDivision[] => {
    const track = this.allCurriculaTracks().find((t) => t.code === 'INTERNATIONAL');
    return track ? resolveIntlDivisionsForModal(track) : [];
  };
  getGradeCodesForIntlStage = (divCode: string, stageCode: string): readonly string[] => resolveGradeCodesForIntlStage(divCode, stageCode);
  getCanonicalGradeMeta = (code: string): IGradeLevelMeta | undefined => resolveCanonicalGradeMeta(code);
  formatGradeDisplay = (code: string, titleEn?: string): string => formatGradeDisplayLabel(code, titleEn);

  // Title Edit Modal
  openEditTrackName(trackCode: CurriculumCode): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    this.titleEditModal.set({
      isOpen: true, type: 'track', trackCode,
      titleAr: track?.nameAr || '', titleEn: track?.nameEn || '',
      labelAr: 'تعديل اسم القسم الدراسي', labelEn: 'Edit Curriculum Track Title'
    });
  }
  openEditDivisionName(trackCode: CurriculumCode, divisionCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const div = track ? resolveIntlDivisionsForModal(track).find((d) => d.code === divisionCode) : undefined;
    this.titleEditModal.set({
      isOpen: true, type: 'division', trackCode, divisionCode,
      titleAr: div?.nameAr || '', titleEn: div?.nameEn || '',
      labelAr: 'تعديل اسم المسار الدولي', labelEn: 'Edit International Division Title'
    });
  }
  openEditStageName(trackCode: CurriculumCode, divisionCode: string, stageCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const div = track ? resolveIntlDivisionsForModal(track).find((d) => d.code === divisionCode) : undefined;
    const stage = div?.stages?.find((s) => s.code === stageCode);
    this.titleEditModal.set({
      isOpen: true, type: 'stage', trackCode, divisionCode, stageCode,
      titleAr: stage?.nameAr || '', titleEn: stage?.nameEn || '',
      labelAr: 'تعديل اسم المرحلة الدراسية', labelEn: 'Edit Academic Stage Title'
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
    const prevTracks = this.allCurriculaTracks();
    this.allCurriculaTracks.update((tracks) => applyTitleEditToTracks(tracks, modal, cleanAr, cleanEn));
    this.closeTitleEditModal();
    this.executeSaveActiveGrades('تم حفظ الاسم بنجاح', false, undefined, () => this.allCurriculaTracks.set(prevTracks));
  }
  closeTitleEditModal = () => this.titleEditModal.update((s) => ({ ...s, isOpen: false }));

  // Grade Add / Edit / Delete
  isGradeInCurrentTrack(gradeCode: string): boolean {
    const track = this.allCurriculaTracks().find((t) => t.code === this.gradeModal().trackCode);
    return Boolean(track?.grades.some((g) => g.code === gradeCode));
  }
  openAddGrade(trackCode: CurriculumCode): void {
    if (trackCode === 'GULF') this.modalAddGradeCountry.set(this.modalGulfCountry());
    const firstRaw = resolveFirstCanonicalGrade(trackCode, this.modalAddGradeCountry(), this.modalAddGradeIntlDivision());
    const first =
      trackCode === 'GULF' && firstRaw
        ? resolveCanonicalGradeForSelection('GULF', firstRaw.code, this.modalAddGradeCountry(), this.allCurriculaTracks()) || firstRaw
        : firstRaw;
    this.gradeModal.set({
      isOpen: true,
      mode: 'add',
      trackCode,
      selectedCanonicalCode: first?.code || '',
      originalCode: '',
      code: first?.code || '',
      titleAr: first?.titleAr || '',
      titleEn: first?.titleEn || ''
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
    const first = resolveFirstCanonicalGrade(
      curr,
      this.modalAddGradeCountry(),
      this.modalAddGradeIntlDivision()
    );
    this.gradeModal.update((s) => ({
      ...s,
      trackCode: curr,
      selectedCanonicalCode: first?.code || '',
      code: first?.code || '',
      titleAr: first?.titleAr || '',
      titleEn: first?.titleEn || ''
    }));
  }
  onModalAddGradeCountryChange(countryCode: AdminGulfCountryCode): void {
    this.modalAddGradeCountry.set(countryCode);
    const first = findGulfCountry(countryCode)?.grades[0];
    if (!first) return;
    const prefill = resolveCanonicalGradeForSelection('GULF', first.code, countryCode, this.allCurriculaTracks()) || first;
    this.gradeModal.update((s) => ({
      ...s, selectedCanonicalCode: prefill.code, code: prefill.code,
      titleAr: prefill.titleAr, titleEn: prefill.titleEn || ''
    }));
  }
  onModalAddGradeIntlDivisionChange(divCode: AdminIntlDivisionCode): void {
    this.modalAddGradeIntlDivision.set(divCode);
    const first = findInternationalDivision(divCode)?.grades[0];
    if (first) {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: first.code,
        code: first.code,
        titleAr: first.titleAr,
        titleEn: first.titleEn || ''
      }));
    }
  }
  onModalGradeChange(gradeCode: string): void {
    if (gradeCode === '__CUSTOM__') {
      this.gradeModal.update((s) => ({
        ...s,
        selectedCanonicalCode: '__CUSTOM__',
        code: '',
        titleAr: '',
        titleEn: ''
      }));
      return;
    }
    const grade = resolveCanonicalGradeForSelection(
      this.gradeModal().trackCode, gradeCode, this.modalAddGradeCountry(), this.allCurriculaTracks()
    );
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
  closeGradeModal = () => this.gradeModal.update((s) => ({ ...s, isOpen: false }));

  saveGradeModal(): void {
    const gm = this.gradeModal();
    const cleanTitleAr = gm.titleAr.trim();
    if (!cleanTitleAr) {
      this.callbacks?.onToast({ text: 'أدخل اسم الصف بالعربية', type: 'error' });
      return;
    }
    const rawCode = gm.code.trim().toUpperCase();
    const cleanCode =
      gm.mode === 'add' && gm.selectedCanonicalCode === '__CUSTOM__' && !rawCode
        ? generateUniqueCustomGradeCode(this.allCurriculaTracks(), gm.trackCode, gm.titleEn)
        : rawCode || gm.originalCode.trim().toUpperCase();
    if (!cleanCode) {
      this.callbacks?.onToast({ text: 'تعذر حفظ الصف، يرجى إعادة المحاولة', type: 'error' });
      return;
    }
    const cleanTitleEn = gm.titleEn.trim() || cleanTitleAr;
    const newGrade = buildSavedGradeOption(
      this.allCurriculaTracks(),
      gm,
      cleanCode,
      cleanTitleAr,
      cleanTitleEn,
      this.modalAddGradeCountry(),
      this.modalAddGradeIntlDivision()
    );
    const prevTracks = this.allCurriculaTracks();
    const prevActive = this.activeGrades();
    const { tracks, updatedExisting } = upsertGradeInTracks(prevTracks, gm, newGrade);
    this.allCurriculaTracks.set(tracks);
    if (gm.mode === 'add') {
      this.activeGrades.update((cur) => (cur.includes(newGrade.code) ? cur : [...cur, newGrade.code]));
    } else if (gm.originalCode !== newGrade.code) {
      this.activeGrades.update((cur) => cur.map((c) => (c === gm.originalCode ? newGrade.code : c)));
    }
    this.closeGradeModal();
    this.executeSaveActiveGrades(
      gm.mode === 'add' ? (updatedExisting ? 'تم تحديث الصف' : 'تمت إضافة الصف') : 'تم تعديل الصف',
      false, undefined, () => { this.allCurriculaTracks.set(prevTracks); this.activeGrades.set(prevActive); }
    );
  }

  deleteGrade(trackCode: CurriculumCode, gradeCode: string): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    const displayed = track ? this.getDisplayedGradesForTrack(track) : [];
    const matched = displayed.find((g) => g.code === gradeCode) || track?.grades.find((g) => g.code === gradeCode);
    const gradeTitle = this.langService.isArabic()
      ? matched?.titleAr || gradeCode
      : matched?.titleEn || matched?.titleAr || gradeCode;
    const copy = buildDeleteGradeConfirmCopy(trackCode, gradeCode, gradeTitle, this.langService.isArabic());
    this.callbacks?.onConfirm(
      copy.title,
      copy.message,
      () => {
        const prevTracks = this.allCurriculaTracks();
        const prevActive = this.activeGrades();
        const nextTracks = prevTracks.map((t) =>
          t.code === trackCode ? { ...t, grades: t.grades.filter((g) => g.code !== gradeCode) } : t
        );
        this.allCurriculaTracks.set(nextTracks);
        const stillInOtherTrack = nextTracks.some((t) => t.grades.some((g) => g.code === gradeCode));
        if (!stillInOtherTrack) this.activeGrades.update((cur) => cur.filter((c) => c !== gradeCode));
        const nextGrade = this.getGradeOptionsForCurriculum(trackCode)[0]?.code || '';
        this.executeSaveActiveGrades(
          this.langService.isArabic() ? `تم حذف "${gradeTitle}"` : `Deleted "${gradeTitle}"`,
          false,
          () => this.callbacks?.onGradeDeleted?.(trackCode, gradeCode, nextGrade),
          () => { this.allCurriculaTracks.set(prevTracks); this.activeGrades.set(prevActive); }
        );
      },
      true,
      copy.confirmLabel,
      copy.cancelLabel
    );
  }

  // Reordering
  isFirstGrade(trackCode: CurriculumCode, gradeCode: string, viewGrades?: IGradeOption[]): boolean {
    const list = viewGrades || this.allCurriculaTracks().find((t) => t.code === trackCode)?.grades || [];
    return list.findIndex((g) => g.code === gradeCode) <= 0;
  }
  isLastGrade(trackCode: CurriculumCode, gradeCode: string, viewGrades?: IGradeOption[]): boolean {
    const list = viewGrades || this.allCurriculaTracks().find((t) => t.code === trackCode)?.grades || [];
    const idx = list.findIndex((g) => g.code === gradeCode);
    return idx < 0 || idx >= list.length - 1;
  }
  moveGrade(trackCode: CurriculumCode, gradeCode: string, delta: -1 | 1, event?: Event, viewGrades?: IGradeOption[]): void {
    event?.stopPropagation(); event?.preventDefault();
    const prevTracks = this.allCurriculaTracks();
    const updated = applyMoveGradeToTracks(prevTracks, trackCode, gradeCode, delta, this.modalGulfCountry(), viewGrades);
    if (!updated) return;
    this.allCurriculaTracks.set(updated);
    this.executeSaveActiveGrades(this.langService.isArabic() ? 'تم تحديث ترتيب الصفوف بنجاح' : 'Grades order updated successfully', false, undefined, () => this.allCurriculaTracks.set(prevTracks));
  }
  moveStage(trackCode: CurriculumCode, divisionCode: string, stageCode: string, delta: -1 | 1): void {
    const prevTracks = this.allCurriculaTracks();
    const updated = applyMoveIntlStageToTracks(prevTracks, trackCode, divisionCode, stageCode, delta);
    if (!updated) return;
    this.allCurriculaTracks.set(updated);
    this.executeSaveActiveGrades(this.langService.isArabic() ? 'تم تحديث ترتيب المراحل بنجاح' : 'Stages order updated successfully', false, undefined, () => this.allCurriculaTracks.set(prevTracks));
  }
  moveGulfStage(trackCode: CurriculumCode, countryCode: string, stageCode: string, delta: -1 | 1): void {
    const prevTracks = this.allCurriculaTracks();
    const updated = applyMoveGulfStageToTracks(prevTracks, trackCode, countryCode, stageCode, delta, this.modalGulfCountry());
    if (!updated) return;
    this.allCurriculaTracks.set(updated);
    this.executeSaveActiveGrades(this.langService.isArabic() ? 'تم تحديث ترتيب المراحل الدراسية بنجاح' : 'Stages order updated successfully', false, undefined, () => this.allCurriculaTracks.set(prevTracks));
  }

  // Persistence
  loadActiveGrades(): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/public/active-grades').subscribe({
      next: (res) => {
        const hasActive = Array.isArray(res?.data?.activeGrades);
        const hasTracks = Array.isArray(res?.data?.curriculaTracks) && res.data.curriculaTracks.length > 0;
        if (hasActive) this.activeGrades.set(res.data.activeGrades);
        const normalized = hasTracks ? normalizeApiCurriculaTracks(res.data.curriculaTracks) : [];
        if (hasTracks) this.allCurriculaTracks.set(normalized);
        if (hasActive || hasTracks) this.adminCatalog.syncActiveGradesAndTracks(this.activeGrades(), normalized);
      }
    });
  }
  confirmSectionChanges(trackCode: CurriculumCode): void {
    const track = this.allCurriculaTracks().find((t) => t.code === trackCode);
    this.callbacks?.onConfirm('حفظ تعديلات القسم', `حفظ وتطبيق تعديلات "${track?.nameAr}"؟`, () => this.executeSaveActiveGrades(`تم حفظ قسم "${track?.nameAr}"`, true), false, 'حفظ', 'تراجع');
  }
  saveActiveGrades(): void {
    this.callbacks?.onConfirm('حفظ الصفوف والمناهج', 'حفظ كافة الصفوف والمناهج المفعلة؟', () => this.executeSaveActiveGrades('تم حفظ الصفوف والمناهج', true), false, 'حفظ', 'تراجع');
  }
  executeSaveActiveGrades(successMessage: string, closeModal = true, onAfterSync?: () => void, onErrorRollback?: () => void): void {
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
          const tracks = this.allCurriculaTracks();
          this.adminCatalog.syncActiveGradesAndTracks(this.activeGrades(), tracks);
          this.discoveryService.syncActiveGradesAndTracks(this.activeGrades(), tracks as any);
          onAfterSync?.();
          this.callbacks?.onToast({ text: successMessage, type: 'success' });
        },
        error: (err) => {
          this.isSavingActiveGrades.set(false);
          onErrorRollback?.();
          this.callbacks?.onToast({ text: err?.error?.message || 'تعذر الحفظ.', type: 'error' });
        }
      });
  }
}
