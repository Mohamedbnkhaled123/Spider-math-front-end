import { Component, ChangeDetectionStrategy, input, output, signal, computed, inject, viewChild, OnInit, OnDestroy, HostListener, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AcademicTermCode, CurriculumCode, IAdminAssessmentQuestion, IAssessmentExtractionSource, ICachedFileSession, ICurriculumDivision, ICurriculumStage, ICurriculumTrack, IGradeOption } from '@core/models';
import { curriculumHasTerms, sortGradesDescending } from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AssessmentDraftService } from '../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import { AppIconComponent, AppIconName } from '../../../shared/components/app-icon/app-icon.component';
import { IVisualMathEditorTarget } from '../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { VisualMathEditorComponent } from '../../../shared/components/visual-math-editor/visual-math-editor.component';
import { ISliceResult } from '../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { AdminCurriculumCatalogService, AdminGulfCountryCode, AdminIntlDivisionCode } from '../shared/admin-curriculum-catalog.service';
import { computeAssessmentModelAnswerStatus } from '../shared/assessment-model-answer-status.util';
import { AdminCurriculumFilterBarComponent } from '../shared/admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import { AdminDraftBannerComponent } from '../shared/admin-draft-banner/admin-draft-banner.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import {
  AssessmentItem,
  AssessmentLectureOption,
  AssessmentSettingsFormValue
} from '../assessment-studio/assessment-studio.models';
import { AssessmentEditorStore } from '../assessment-studio/services/assessment-editor.store';
import { AssessmentCreateModalComponent } from '../assessment-studio/assessment-create-modal/assessment-create-modal.component';
import { AssessmentEditorModalComponent } from '../assessment-studio/assessment-editor-modal/assessment-editor-modal.component';
import { AssessmentPreviewModalComponent } from '../assessment-studio/assessment-preview-modal/assessment-preview-modal.component';
import {
  AssessmentAdminItem,
  LectureAdminItem,
  UnitPackageAdminItem
} from './curriculum-studio.models';
import {
  formatScheduleDateTimeLabel,
  toAssessmentAdminItem,
  toAssessmentItem
} from './curriculum-studio.mappers';
import { CurriculumGradesStore } from './services/curriculum-grades.store';
import { CurriculumContentStore } from './services/curriculum-content.store';
import { CurriculumLecturesStore } from './services/curriculum-lectures.store';
import { CurriculumAssessmentCreatorStore } from './services/curriculum-assessment-creator.store';
import { ActiveGradesManagerComponent } from './active-grades-manager/active-grades-manager.component';
import { UnitAndLectureModalsComponent } from './unit-and-lecture-modals/unit-and-lecture-modals.component';
import { GradeStudentPreviewModalComponent } from './grade-student-preview-modal/grade-student-preview-modal.component';
import { bindCurriculumStudioReloadState } from './curriculum-studio-reload.helper';

export { sortGradesDescending };

@Component({
  selector: 'app-curriculum-studio',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    AdminCurriculumFilterBarComponent,
    AdminDraftBannerComponent,
    AdminConfirmDialogComponent,
    ActiveGradesManagerComponent,
    UnitAndLectureModalsComponent,
    AssessmentCreateModalComponent,
    AssessmentEditorModalComponent,
    AssessmentPreviewModalComponent,
    GradeStudentPreviewModalComponent
  ],
  providers: [
    CurriculumGradesStore,
    CurriculumLecturesStore,
    CurriculumContentStore,
    CurriculumAssessmentCreatorStore,
    AssessmentEditorStore
  ],
  templateUrl: './curriculum-studio.component.html',
  styleUrl: './curriculum-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumStudioComponent implements OnInit, OnDestroy {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  readonly draftService = inject(AssessmentDraftService);
  readonly gradesStore = inject(CurriculumGradesStore);
  readonly lecturesStore = inject(CurriculumLecturesStore);
  readonly contentStore = inject(CurriculumContentStore);
  readonly creatorStore = inject(CurriculumAssessmentCreatorStore);
  readonly editorStore = inject(AssessmentEditorStore);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);

  readonly editorModalRef = viewChild(AssessmentEditorModalComponent);

  // Inputs
  readonly units = input.required<UnitPackageAdminItem[]>();
  readonly selectedCurriculum = input.required<CurriculumCode>();
  readonly selectedGrade = input.required<string>();
  readonly selectedTerm = input.required<AcademicTermCode>();
  readonly activeAcademicTerm = input<AcademicTermCode>('TERM_1');
  readonly isLoading = input<boolean>(false);

  // Outputs
  readonly curriculumChange = output<CurriculumCode>();
  readonly gradeChange = output<string>();
  readonly termChange = output<AcademicTermCode>();
  readonly unitUpdated = output<UnitPackageAdminItem>();
  readonly unitsReordered = output<UnitPackageAdminItem[]>();
  readonly unitDeleted = output<string>();
  readonly unitCreated = output<Partial<UnitPackageAdminItem>>();
  readonly assessmentSaved = output<AssessmentAdminItem>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  // Preview & Confirm Dialog State
  readonly previewAssessment = signal<AssessmentItem | null>(null);
  readonly isPreviewModalOpen = signal<boolean>(false);
  readonly isStudentPreviewOpen = signal<boolean>(false);
  readonly confirmDialog = signal<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    isDestructive: boolean;
    action: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'تأكيد',
    cancelLabel: 'إلغاء',
    isDestructive: false,
    action: () => {}
  });

  // Direct Signal References to Stores
  readonly isReorderingUnit = this.contentStore.isReorderingUnit;
  readonly isReorderingLecture = this.lecturesStore.isReorderingLecture;
  readonly lecturesPageStep = this.lecturesStore.lecturesPageStep;
  readonly visibleLecturesByUnit = this.lecturesStore.visibleLecturesByUnit;
  readonly assessmentsPageStep = this.lecturesStore.assessmentsPageStep;
  readonly visibleAssessmentsByUnit = this.lecturesStore.visibleAssessmentsByUnit;
  readonly isUnitModalOpen = this.contentStore.isUnitModalOpen;
  readonly isEditUnitModalOpen = this.contentStore.isEditUnitModalOpen;
  readonly isSavingUnit = this.contentStore.isSavingUnit;
  readonly unitForm = this.contentStore.unitForm;
  readonly editUnitForm = this.contentStore.editUnitForm;
  readonly isLectureModalOpen = this.lecturesStore.isLectureModalOpen;
  readonly isEditLectureModalOpen = this.lecturesStore.isEditLectureModalOpen;
  readonly isSavingLecture = this.lecturesStore.isSavingLecture;
  readonly lectureForm = this.lecturesStore.lectureForm;
  readonly editLectureForm = this.lecturesStore.editLectureForm;

  readonly pendingDraft = this.creatorStore.pendingDraft;
  readonly pendingDraftSummary = this.creatorStore.pendingDraftSummary;
  readonly isCreateAssessmentModalOpen = this.creatorStore.isCreateAssessmentModalOpen;
  readonly activeUnitForAssessment = this.creatorStore.activeUnitForAssessment;
  readonly createErrorMessage = this.creatorStore.createErrorMessage;
  readonly isSavingCreateAssessment = this.creatorStore.isSavingCreateAssessment;
  readonly isRefSheetActiveInCreateAssessment = this.creatorStore.isRefSheetActiveInCreateAssessment;
  readonly newAssessmentForm = this.creatorStore.newAssessmentForm;
  readonly createModalFormValue = this.creatorStore.createModalFormValue;
  readonly activeUnitLectureOptions = this.creatorStore.activeUnitLectureOptions;

  readonly GULF_COUNTRIES = this.gradesStore.GULF_COUNTRIES;
  readonly activeGrades = this.gradesStore.activeGrades;
  readonly allCurriculaTracks = this.gradesStore.allCurriculaTracks;
  readonly isGradesModalOpen = this.gradesStore.isGradesModalOpen;
  readonly isSavingActiveGrades = this.gradesStore.isSavingActiveGrades;
  readonly isGradesOverviewExpanded = this.gradesStore.isGradesOverviewExpanded;
  readonly selectedGulfCountry = this.gradesStore.selectedGulfCountry;
  readonly modalGulfCountry = this.gradesStore.modalGulfCountry;
  readonly modalAddGradeCountry = this.gradesStore.modalAddGradeCountry;
  readonly modalAddGradeIntlDivision = this.gradesStore.modalAddGradeIntlDivision;
  readonly selectedIntlDivision = this.gradesStore.selectedIntlDivision;
  readonly modalIntlDivision = this.gradesStore.modalIntlDivision;
  readonly gradeModal = this.gradesStore.gradeModal;
  readonly titleEditModal = this.gradesStore.titleEditModal;
  readonly canonicalGradesForModal = this.gradesStore.canonicalGradesForModal;

  readonly isAssessmentEditorOpen = this.editorStore.isEditorOpen;
  readonly activeAssessment =
    this.editorStore.activeAssessment as unknown as WritableSignal<AssessmentAdminItem | null>;
  readonly autoRegradeWarning = this.editorStore.autoRegradeWarning;
  readonly isRefSheetActiveInCurriculum = this.editorStore.isRefSheetActiveInEditor;
  readonly isAiExtractionModalOpen = this.editorStore.isAiExtractionModalOpen;
  readonly isManualSlicerOpen = this.editorStore.isManualSlicerOpen;
  readonly cachedFileSession = this.editorStore.cachedFileSession;
  readonly activeQuestionForSlicing = this.editorStore.activeQuestionForSlicing;
  readonly isMathKeyboardOpen = this.editorStore.isMathKeyboardOpen;
  readonly mathKeyboardTarget = this.editorStore.mathKeyboardTarget;
  readonly editingQuestionId = this.editorStore.editingQuestionId;
  readonly newQuestionType = this.editorStore.newQuestionType;
  readonly newQuestionTextAr = this.editorStore.newQuestionTextAr;
  readonly newQuestionImageUrl = this.editorStore.newQuestionImageUrl;
  readonly newQuestionOptions = this.editorStore.newQuestionOptions;
  readonly newQuestionCorrectIndex = this.editorStore.newQuestionCorrectIndex;
  readonly newQuestionAcceptedAnswers = this.editorStore.newQuestionAcceptedAnswers;
  readonly newQuestionPoints = this.editorStore.newQuestionPoints;
  readonly newQuestionModuleIndex = this.editorStore.newQuestionModuleIndex;
  readonly moduleFilterTab = this.editorStore.moduleFilterTab;
  readonly module1QuestionsCount = this.editorStore.module1QuestionsCount;
  readonly module2QuestionsCount = this.editorStore.module2QuestionsCount;
  readonly filteredQuestions = this.editorStore.editorFilteredQuestions;
  private readonly assessmentFileSessions = this.editorStore.assessmentFileSessions;

  readonly currentCurriculumHasTerms = computed<boolean>(() =>
    curriculumHasTerms(this.selectedCurriculum())
  );
  readonly getModelAnswerStatus = computeAssessmentModelAnswerStatus;
  readonly gradeOptions = computed<IGradeOption[]>(() =>
    this.gradesStore.getGradeOptionsForCurriculum(this.selectedCurriculum())
  );
  readonly activeEditorLectureOptions = computed<AssessmentLectureOption[]>(() => {
    const unitId = this.editorStore.activeAssessment()?.unitId;
    if (!unitId) return [];
    const unit = (this.units() || []).find((u) => u.id === unitId);
    return (unit?.lectures || []).map((l, idx) => ({
      id: l.id,
      order: idx + 1,
      titleAr: l.titleAr || l.titleEn || `محاضرة ${idx + 1}`
    }));
  });

  constructor() {
    const getScope = () => ({
      curriculum: this.selectedCurriculum(),
      gradeLevel: this.selectedGrade(),
      term: this.selectedTerm()
    });
    const onToast = (t: { text: string; type: 'success' | 'warning' | 'error' }) =>
      this.toastTriggered.emit(t);
    const onConfirm = (
      title: string,
      msg: string,
      act: () => void,
      destructive?: boolean,
      confirmLbl?: string,
      cancelLbl?: string
    ) => this.openConfirm(title, msg, act, destructive, confirmLbl, cancelLbl);

    this.gradesStore.bindCallbacks({
      onToast,
      onConfirm,
      onGradeAutoSelect: (code) => this.gradeChange.emit(code),
      onGradeDeleted: (trackCode, gradeCode, nextGradeCode) => {
        if (this.selectedCurriculum() === trackCode && this.selectedGrade() === gradeCode) {
          this.gradeChange.emit(nextGradeCode);
        }
      }
    });

    this.contentStore.bindCallbacks({
      getUnits: () => this.units(),
      getScope,
      onUnitUpdated: (u) => this.unitUpdated.emit(u),
      onUnitsReordered: (list) => this.unitsReordered.emit(list),
      onUnitDeleted: (id) => this.unitDeleted.emit(id),
      onUnitCreated: (u) => this.unitCreated.emit(u),
      onToast,
      onConfirm
    });

    this.creatorStore.bindCallbacks({
      getScope,
      getUnits: () => this.units(),
      onUnitUpdated: (u) => this.unitUpdated.emit(u),
      onAssessmentSaved: (asm) => this.assessmentSaved.emit(asm),
      onOpenEditor: (asm) => this.openAssessmentEditor(asm),
      onRestoreComposerSnapshot: (snap) => this.editorStore.restoreComposerFromSnapshot(snap),
      onToast,
      onConfirm
    });

    this.editorStore.bindCallbacks({
      modalNavId: 'curriculum-assessment-editor',
      studioContext: 'CURRICULUM_STUDIO',
      getDefaultScope: getScope,
      onToast,
      onSyncItem: (asm) => this.assessmentSaved.emit(toAssessmentAdminItem(asm)),
      onSavedSuccess: (savedAsm, wasRegrade) => {
        const finalDuration = savedAsm.isMultiModule
          ? (Number(savedAsm.module1TimeMinutes) || 35) + (Number(savedAsm.module2TimeMinutes) || 35)
          : savedAsm.durationMinutes;
        this.pendingDraft.set(null);
        this.assessmentSaved.emit(toAssessmentAdminItem({ ...savedAsm, durationMinutes: finalDuration }));
        onToast({
          text: wasRegrade ? 'تم الحفظ وإعادة التصحيح' : 'تم حفظ التقييم بنجاح',
          type: 'success'
        });
      },
      onClosed: () => {},
      onConfirmDeleteQuestion: (order, confirmFn) =>
        onConfirm('حذف السؤال', `حذف السؤال #${order}؟`, confirmFn, true, 'نعم، احذف السؤال', 'إلغاء'),
      onConfirmDeleteQuestions: (count, confirmFn) =>
        onConfirm('حذف الأسئلة المحددة', `هل أنتِ متأكدة من حذف ${count} سؤال محدد نهائياً من الاختبار؟`, confirmFn, true, 'نعم، احذف المحدد', 'إلغاء'),
      onTriggerDraftAutoSave: (immediate) => this.triggerDraftAutoSave(immediate)
    });

    bindCurriculumStudioReloadState(
      this,
      this.editorStore.editorActiveTab,
      (asm) => toAssessmentItem(asm, getScope()),
      this.reloadState,
      this.scrollRestoration
    );
  }

  ngOnInit(): void {
    this.loadActiveGrades();
    this.creatorStore.checkForPendingDrafts();
  }

  ngOnDestroy(): void {
    this.editorStore.isDestroyed = true;
    this.isMathKeyboardOpen.set(false);
    this.mathKeyboardTarget.set(null);
  }

  @HostListener('window:beforeunload')
  onBeforeUnload(): void {
    if (this.isAssessmentEditorOpen() && this.activeAssessment()) {
      this.triggerDraftAutoSave(true);
    }
  }

  // Preview & Confirm Modals
  openPreviewModal(asm: AssessmentItem): void {
    this.viewTransition.run(() => {
      this.previewAssessment.set(asm);
      this.isPreviewModalOpen.set(true);
    });
  }
  closePreviewModal(): void {
    this.viewTransition.run(() => {
      this.isPreviewModalOpen.set(false);
      this.previewAssessment.set(null);
    });
  }
  openStudentPreview(): void {
    this.viewTransition.run(() => this.isStudentPreviewOpen.set(true));
  }
  closeStudentPreview(): void {
    this.viewTransition.run(() => this.isStudentPreviewOpen.set(false));
  }
  openConfirm(
    title: string,
    message: string,
    action: () => void,
    isDestructive = false,
    confirmLabel = 'تأكيد',
    cancelLabel = 'إلغاء'
  ): void {
    this.confirmDialog.set({ isOpen: true, title, message, confirmLabel, cancelLabel, isDestructive, action });
  }
  closeConfirm(): void {
    this.confirmDialog.update((s) => ({ ...s, isOpen: false }));
  }
  proceedConfirm(): void {
    const act = this.confirmDialog().action;
    this.closeConfirm();
    if (act) act();
  }

  // Scope Selection
  selectCurriculum(curr: CurriculumCode | 'ALL'): void {
    if (curr === 'ALL') return;
    this.visibleAssessmentsByUnit.set({});
    this.curriculumChange.emit(curr);
    if (curr === 'GULF') {
      const gulfGrades = this.gradesStore.getGradeOptionsForCurriculum('GULF');
      if (gulfGrades.length) this.gradeChange.emit(gulfGrades[0].code);
    } else if (curr === 'INTERNATIONAL') {
      const stages = this.gradesStore.getIntlStagesForSelectedDivision();
      if (stages.length > 0) {
        const grades = this.gradesStore.getGradesForIntlStageInDivision(stages[0]);
        if (grades.length > 0) this.gradeChange.emit(grades[0].code);
      }
    } else {
      const track = this.allCurriculaTracks().find((t) => t.code === curr);
      if (track?.grades.length) this.gradeChange.emit(track.grades[0].code);
    }
  }
  selectGrade(grade: string): void {
    this.visibleAssessmentsByUnit.set({});
    this.gradeChange.emit(grade);
  }
  selectTerm(term: AcademicTermCode | 'ALL'): void {
    if (term === 'ALL') return;
    this.visibleAssessmentsByUnit.set({});
    this.termChange.emit(term);
  }
  selectGulfCountry(code: AdminGulfCountryCode | 'ALL'): void {
    if (code !== 'ALL') this.gradesStore.selectGulfCountry(code, this.selectedGrade());
  }
  selectIntlDivision(code: AdminIntlDivisionCode | 'ALL'): void {
    if (code !== 'ALL') this.gradesStore.selectIntlDivision(code);
  }

  // Grades Store Facade
  loadActiveGrades = () => this.gradesStore.loadActiveGrades();
  toggleOverviewTrack = (code: string) => this.gradesStore.toggleOverviewTrack(code);
  isOverviewTrackExpanded = (code: string) => this.gradesStore.isOverviewTrackExpanded(code);
  getActiveGradesCountForList = (grades: IGradeOption[]) => this.gradesStore.getActiveGradesCountForList(grades);
  selectModalGulfCountry = (code: AdminGulfCountryCode) => this.gradesStore.selectModalGulfCountry(code);
  selectModalIntlDivision = (code: string) => this.gradesStore.selectModalIntlDivision(code);
  getGulfStagesForModal = (track?: ICurriculumTrack) => this.gradesStore.getGulfStagesForModal(track);
  getGradesForGulfStage = (stage: { gradeCodes?: readonly string[] }, track: ICurriculumTrack) =>
    this.gradesStore.getGradesForGulfStage(stage, track);
  getOtherGulfGrades = (track: ICurriculumTrack) => this.gradesStore.getOtherGulfGrades(track);
  getDisplayedGradesForTrack = (track: ICurriculumTrack) => this.gradesStore.getDisplayedGradesForTrack(track);
  getOverviewGradesForTrack = (track: ICurriculumTrack) => this.gradesStore.getOverviewGradesForTrack(track);
  getIntlDivisions = () => this.gradesStore.getIntlDivisions();
  getIntlStagesForSelectedDivision = () => this.gradesStore.getIntlStagesForSelectedDivision();
  getGradesForIntlStageInDivision = (stage: { gradeCodes: readonly string[] }) =>
    this.gradesStore.getGradesForIntlStageInDivision(stage);
  getIntlDivisionsForModal = (track: ICurriculumTrack): ICurriculumDivision[] =>
    this.gradesStore.getIntlDivisionsForModal(track);
  getStagesForModalIntlDivision = (track: ICurriculumTrack): ICurriculumStage[] =>
    this.gradesStore.getStagesForModalIntlDivision(track);
  getGradesForIntlStage = (stage: ICurriculumStage, track: ICurriculumTrack) =>
    this.gradesStore.getGradesForIntlStage(stage, track);
  getOtherIntlGrades = (track: ICurriculumTrack) => this.gradesStore.getOtherIntlGrades(track);
  getDivisionIcon = (name?: string, code?: string): AppIconName => this.gradesStore.getDivisionIcon(name, code);
  getCurriculumTrackName = (code: CurriculumCode) => this.gradesStore.getCurriculumTrackName(code);
  openGradesModal = () => this.gradesStore.openGradesModal();
  openAddGrade = (trackCode?: CurriculumCode) =>
    this.gradesStore.openAddGrade(trackCode || this.selectedCurriculum() || 'EGYPTIAN');
  openEditGrade = (trackCode: CurriculumCode, grade: IGradeOption) =>
    this.gradesStore.openEditGrade(trackCode, grade);
  onModalAddGradeCountryChange = (code: AdminGulfCountryCode) =>
    this.gradesStore.onModalAddGradeCountryChange(code);
  onModalGradeChange = (code: string) => this.gradesStore.onModalGradeChange(code);
  saveGradeModal = () => this.gradesStore.saveGradeModal();
  openEditTrackName = (trackCode: CurriculumCode) => this.gradesStore.openEditTrackName(trackCode);
  openEditDivisionName = (trackCode: CurriculumCode, divisionCode: string) =>
    this.gradesStore.openEditDivisionName(trackCode, divisionCode);
  openEditStageName = (trackCode: CurriculumCode, divisionCode: string, stageCode: string) =>
    this.gradesStore.openEditStageName(trackCode, divisionCode, stageCode);
  saveTitleEditModal = () => this.gradesStore.saveTitleEditModal();
  moveGradeUp = (trackCode: CurriculumCode, gradeCode: string, event?: Event, viewGrades?: IGradeOption[]) =>
    this.gradesStore.moveGrade(trackCode, gradeCode, -1, event, viewGrades);
  moveGradeDown = (trackCode: CurriculumCode, gradeCode: string, event?: Event, viewGrades?: IGradeOption[]) =>
    this.gradesStore.moveGrade(trackCode, gradeCode, 1, event, viewGrades);
  moveStageUp = (trackCode: CurriculumCode, divisionCode: string, stageCode: string) =>
    this.gradesStore.moveStage(trackCode, divisionCode, stageCode, -1);
  moveStageDown = (trackCode: CurriculumCode, divisionCode: string, stageCode: string) =>
    this.gradesStore.moveStage(trackCode, divisionCode, stageCode, 1);
  moveGulfStageUp = (trackCode: CurriculumCode, countryCode: string, stageCode: string) =>
    this.gradesStore.moveGulfStage(trackCode, countryCode, stageCode, -1);
  moveGulfStageDown = (trackCode: CurriculumCode, countryCode: string, stageCode: string) =>
    this.gradesStore.moveGulfStage(trackCode, countryCode, stageCode, 1);

  // Content Store Facade (Units, Lectures, Pagination)
  togglePublish = (unit: UnitPackageAdminItem) => this.contentStore.togglePublish(unit);
  moveUnitUp = (index: number) => this.contentStore.moveUnitUp(index);
  moveUnitDown = (index: number) => this.contentStore.moveUnitDown(index);
  deleteUnit = (unit: UnitPackageAdminItem) => this.contentStore.deleteUnit(unit);
  hasDiscount = (unit: UnitPackageAdminItem) => this.contentStore.hasDiscount(unit);
  getDiscountPercentage = (unit: UnitPackageAdminItem) => this.contentStore.getDiscountPercentage(unit);
  onDiscountToggle = (isEdit: boolean) => this.contentStore.onDiscountToggle(isEdit);
  onOriginalPriceChange = (isEdit: boolean, val: any) => this.contentStore.onOriginalPriceChange(isEdit, val);
  onDiscountPercentageChange = (isEdit: boolean, val: any) =>
    this.contentStore.onDiscountPercentageChange(isEdit, val);
  onFinalPriceChange = (isEdit: boolean, val: any) => this.contentStore.onFinalPriceChange(isEdit, val);
  openCreateUnitModal = () => this.contentStore.openCreateUnitModal();
  openEditUnitModal = (unit: UnitPackageAdminItem) => this.contentStore.openEditUnitModal(unit);
  saveUnitPackage = () => this.contentStore.saveUnitPackage();
  saveEditedUnit = () => this.contentStore.saveEditedUnit();
  openLectureModal = (unit: UnitPackageAdminItem) => this.lecturesStore.openLectureModal(unit);
  openEditLectureModal = (unit: UnitPackageAdminItem, lec: LectureAdminItem) =>
    this.lecturesStore.openEditLectureModal(unit, lec);
  saveLecture = () => this.lecturesStore.saveLecture();
  saveEditedLecture = () => this.lecturesStore.saveEditedLecture();
  moveLectureUp = (unit: UnitPackageAdminItem, index: number) => this.lecturesStore.moveLectureUp(unit, index);
  moveLectureDown = (unit: UnitPackageAdminItem, index: number) =>
    this.lecturesStore.moveLectureDown(unit, index);
  deleteLecture = (unit: UnitPackageAdminItem, lectureId: string) =>
    this.lecturesStore.deleteLecture(unit, lectureId);
  toggleLectureFree = (unit: UnitPackageAdminItem, lec: LectureAdminItem, event?: Event) =>
    this.lecturesStore.toggleLectureFree(unit, lec, event);
  getAssessmentForLecture = (unit: UnitPackageAdminItem, lectureId: string) =>
    this.lecturesStore.getAssessmentForLecture(unit, lectureId);
  getVisibleLectures = (unit: UnitPackageAdminItem) => this.lecturesStore.getVisibleLectures(unit);
  getRemainingLecturesCount = (unit: UnitPackageAdminItem) => this.lecturesStore.getRemainingLecturesCount(unit);
  getNextLecturesBatchCount = (unit: UnitPackageAdminItem) => this.lecturesStore.getNextLecturesBatchCount(unit);
  canShowLessLectures = (unit: UnitPackageAdminItem) => this.lecturesStore.canShowLessLectures(unit);
  showMoreUnitLectures = (unitId: string) => this.lecturesStore.showMoreUnitLectures(unitId);
  showLessUnitLectures = (unitId: string) => this.lecturesStore.showLessUnitLectures(unitId);
  getVisibleAssessments = (unit: UnitPackageAdminItem) => this.lecturesStore.getVisibleAssessments(unit);
  getRemainingAssessmentsCount = (unit: UnitPackageAdminItem) =>
    this.lecturesStore.getRemainingAssessmentsCount(unit);
  getNextAssessmentsBatchCount = (unit: UnitPackageAdminItem) =>
    this.lecturesStore.getNextAssessmentsBatchCount(unit);
  canShowLessAssessments = (unit: UnitPackageAdminItem) => this.lecturesStore.canShowLessAssessments(unit);
  showMoreUnitAssessments = (unitId: string) => this.lecturesStore.showMoreUnitAssessments(unitId);
  showLessUnitAssessments = (unitId: string) => this.lecturesStore.showLessUnitAssessments(unitId);

  // Assessment Creator & Draft Facade
  openQuizModalFromLectureModal(): void {
    const unit = this.lecturesStore.activeUnitForLecture();
    this.isLectureModalOpen.set(false);
    if (unit) this.creatorStore.openCreateAssessmentModal(unit);
  }
  checkForPendingDrafts = () => this.creatorStore.checkForPendingDrafts();
  openCreateAssessmentModal = (unit: UnitPackageAdminItem, targetLectureId?: string) =>
    this.creatorStore.openCreateAssessmentModal(unit, targetLectureId);
  openCreateGeneralAssessmentModal = () => this.creatorStore.openCreateGeneralAssessmentModal();
  onCreateModalFormChange = (next: AssessmentSettingsFormValue) =>
    this.creatorStore.onCreateModalFormChange(next);
  setAssessmentType = (type: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM') =>
    this.creatorStore.setAssessmentType(type);
  toggleCreateAssessmentMultiModule = () => this.creatorStore.toggleCreateAssessmentMultiModule();
  setReferenceSheetActiveInCreateAssessment = (active: boolean) =>
    this.creatorStore.setReferenceSheetActiveInCreateAssessment(active);
  onReferenceSheetUploadedInCreateAssessment = (url: string) =>
    this.creatorStore.onReferenceSheetUploadedInCreateAssessment(url);
  removeReferenceSheetInCreateAssessment = () => this.creatorStore.removeReferenceSheetInCreateAssessment();
  saveNewAssessment = () => this.creatorStore.saveNewAssessment();
  readonly isReorderingAssessment = this.creatorStore.isReorderingAssessment;
  moveAssessmentUp = (unit: UnitPackageAdminItem, index: number) =>
    this.creatorStore.moveAssessmentUp(unit, index);
  moveAssessmentDown = (unit: UnitPackageAdminItem, index: number) =>
    this.creatorStore.moveAssessmentDown(unit, index);
  deleteAssessment = (unit: UnitPackageAdminItem, assessmentId: string) =>
    this.creatorStore.deleteAssessment(unit, assessmentId);
  toggleAssessmentPublish = (unit: UnitPackageAdminItem, asm: AssessmentAdminItem, event?: Event) =>
    this.creatorStore.toggleAssessmentPublish(unit, asm, event);
  toggleAssessmentFree = (unit: UnitPackageAdminItem, asm: AssessmentAdminItem, event?: Event) =>
    this.creatorStore.toggleAssessmentFree(unit, asm, event);
  restoreDraft = (draft: AssessmentDraft) => this.creatorStore.restoreDraft(draft);
  discardDraft = (draftId: string) => this.creatorStore.discardDraft(draftId);

  // Assessment Editor Store Facade
  openAssessmentEditor(
    asm: AssessmentAdminItem,
    initialTab: 'SETTINGS' | 'QUESTIONS' = 'QUESTIONS'
  ): void {
    this.editorStore.openEditor(
      toAssessmentItem(asm, {
        curriculum: this.selectedCurriculum(),
        gradeLevel: this.selectedGrade(),
        term: this.selectedTerm()
      }),
      initialTab,
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    );
  }
  closeAssessmentEditor = () => this.editorStore.closeEditor();
  saveAssessmentSettings = () => this.editorStore.saveAssessmentEditor();
  addQuestionToAssessment = () => this.editorStore.saveQuestion(true, 'curriculum-question-');
  editQuestion = (q: IAdminAssessmentQuestion) => this.editorStore.editQuestion(q, 'curriculum-question-');
  cancelQuestionEdit = () => this.editorStore.cancelQuestionEdit('curriculum-question-');
  toggleEditorMultiModule = () => this.editorStore.toggleEditorMultiModule();
  selectModuleFilterTab = (tab: 'ALL' | 1 | 2) => this.editorStore.selectModuleFilterTab(tab);
  selectComposerModule = (mod: 1 | 2) => this.editorStore.selectComposerModule(mod);
  onQuestionsExtracted = (extracted: IAdminAssessmentQuestion[]) =>
    this.editorStore.onQuestionsExtracted(extracted);
  onFileSessionCached = (session: ICachedFileSession) => this.editorStore.onFileSessionCached(session);
  onExtractionSourceUpdated = (source: IAssessmentExtractionSource | null) =>
    this.editorStore.onExtractionSourceUpdated(source);
  onManualSliceSaved = (result: ISliceResult) => this.editorStore.onManualSliceSaved(result);
  openMathKeyboard = (target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget) =>
    this.editorModalRef()?.openMathKeyboard(target);
  visualEditors = (): readonly VisualMathEditorComponent[] => this.editorModalRef()?.visualEditors() || [];
  triggerDraftAutoSave = (immediate = false) => this.editorStore.executeDraftAutoSave(immediate);
  formatScheduleDateTime = (iso?: string | null): string =>
    formatScheduleDateTimeLabel(iso, this.langService.isArabic());
}
