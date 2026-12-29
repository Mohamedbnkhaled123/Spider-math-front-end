import { effect } from '@angular/core';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AssessmentAdminItem, UnitPackageAdminItem } from './curriculum-studio.models';
import { AssessmentItem } from '../assessment-studio/assessment-studio.models';

export interface ICurriculumStudioReloadSnapshot {
  readonly visibleLecturesByUnit?: Record<string, number>;
  readonly visibleAssessmentsByUnit?: Record<string, number>;
  readonly isStudentPreviewOpen?: boolean;
  readonly isGradesModalOpen?: boolean;
  readonly previewAssessmentId?: string | null;
  readonly editor?: {
    readonly assessmentId: string;
    readonly tab: 'SETTINGS' | 'QUESTIONS';
    readonly editingQuestionId: string | null;
  } | null;
  readonly isUnitModalOpen?: boolean;
  readonly isEditUnitModalOpen?: boolean;
  readonly editUnitId?: string | null;
  readonly isLectureModalOpen?: boolean;
  readonly lectureUnitId?: string | null;
  readonly isEditLectureModalOpen?: boolean;
  readonly editLectureUnitId?: string | null;
  readonly editLectureId?: string | null;
  readonly isCreateAssessmentModalOpen?: boolean;
  readonly createAssessmentUnitId?: string | null;
}

export interface ICurriculumStudioReloadHost {
  readonly units: () => UnitPackageAdminItem[];
  readonly visibleLecturesByUnit: { (): Record<string, number>; set: (v: Record<string, number>) => void };
  readonly visibleAssessmentsByUnit: { (): Record<string, number>; set: (v: Record<string, number>) => void };
  readonly isStudentPreviewOpen: { (): boolean; set: (v: boolean) => void };
  readonly isGradesModalOpen: { (): boolean; set: (v: boolean) => void };
  readonly isPreviewModalOpen: () => boolean;
  readonly previewAssessment: () => AssessmentItem | null;
  readonly isAssessmentEditorOpen: () => boolean;
  readonly activeAssessment: () => AssessmentAdminItem | null;
  readonly editingQuestionId: () => string | null;
  readonly isUnitModalOpen: { (): boolean; set: (v: boolean) => void };
  readonly isEditUnitModalOpen: () => boolean;
  readonly unitForm: { (): any; set: (v: any) => void };
  readonly editUnitForm: { (): any; set: (v: any) => void };
  readonly isLectureModalOpen: () => boolean;
  readonly isEditLectureModalOpen: () => boolean;
  readonly lectureForm: { (): any; set: (v: any) => void };
  readonly editLectureForm: { (): any; set: (v: any) => void };
  readonly isCreateAssessmentModalOpen: () => boolean;
  readonly activeUnitForAssessment: () => UnitPackageAdminItem | null;
  readonly newAssessmentForm: { (): any; set: (v: any) => void };
  openPreviewModal(asm: AssessmentItem): void;
  openAssessmentEditor(asm: AssessmentAdminItem, tab?: 'SETTINGS' | 'QUESTIONS'): void;
  openEditUnitModal(unit: UnitPackageAdminItem): void;
  openLectureModal(unit: UnitPackageAdminItem): void;
  openEditLectureModal(unit: UnitPackageAdminItem, lec: any): void;
  openCreateAssessmentModal(unit: UnitPackageAdminItem): void;
  editQuestion(q: any): void;
}

const VIEW_KEY = 'admin_curriculum_studio';
const UNIT_DRAFT_KEY = 'admin_curriculum_unit_draft';
const LECTURE_DRAFT_KEY = 'admin_curriculum_lecture_draft';

/**
 * Connects CurriculumStudioComponent to UiReloadStateService + ScrollRestorationService
 * for race-free reload restoration of expanded "See More" lists, modals, and text drafts.
 */
export function bindCurriculumStudioReloadState(
  host: ICurriculumStudioReloadHost,
  editorActiveTab: () => 'SETTINGS' | 'QUESTIONS',
  toAssessmentItemFn: (asm: AssessmentAdminItem) => AssessmentItem,
  reloadState: UiReloadStateService,
  scrollRestoration: ScrollRestorationService
): void {
  const saved = reloadState.readReloadViewState<ICurriculumStudioReloadSnapshot>(VIEW_KEY);
  const sessionSaved = reloadState.readSessionViewState<ICurriculumStudioReloadSnapshot>(VIEW_KEY);
  let pendingEditor = saved?.editor ?? sessionSaved?.editor ?? null;
  let pendingEditorPostOpen: { assessmentId: string; editingQuestionId: string | null } | null = null;
  let pendingPreviewId = saved?.previewAssessmentId ?? null;
  let pendingEditUnitId = saved?.isEditUnitModalOpen ? (saved.editUnitId ?? null) : null;
  let pendingLectureUnitId = saved?.isLectureModalOpen ? (saved.lectureUnitId ?? null) : null;
  let pendingEditLecture =
    saved?.isEditLectureModalOpen && saved.editLectureUnitId && saved.editLectureId
      ? { unitId: saved.editLectureUnitId, lectureId: saved.editLectureId }
      : null;
  let pendingCreateAsmUnitId = saved?.isCreateAssessmentModalOpen
    ? (saved.createAssessmentUnitId ?? null)
    : null;
  let initialized = false;

  if (saved) {
    if (saved.visibleLecturesByUnit && Object.keys(saved.visibleLecturesByUnit).length > 0) {
      host.visibleLecturesByUnit.set({ ...saved.visibleLecturesByUnit });
    }
    if (saved.visibleAssessmentsByUnit && Object.keys(saved.visibleAssessmentsByUnit).length > 0) {
      host.visibleAssessmentsByUnit.set({ ...saved.visibleAssessmentsByUnit });
    }
    if (saved.isStudentPreviewOpen) {
      host.isStudentPreviewOpen.set(true);
      scrollRestoration.notifyDynamicViewRestored();
    }
    if (saved.isGradesModalOpen) {
      host.isGradesModalOpen.set(true);
      scrollRestoration.notifyDynamicViewRestored();
    }
    if (saved.isUnitModalOpen) {
      host.isUnitModalOpen.set(true);
      const draft = reloadState.readReloadDraft<Record<string, unknown>>(UNIT_DRAFT_KEY);
      if (draft) host.unitForm.set({ ...host.unitForm(), ...draft });
      scrollRestoration.notifyDynamicViewRestored();
    }
  }
  initialized = true;

  // Save state snapshot without clobbering still-pending async modal replays
  effect(() => {
    const visibleLectures = host.visibleLecturesByUnit();
    const visibleAssessments = host.visibleAssessmentsByUnit();
    const studentPreview = host.isStudentPreviewOpen();
    const gradesModal = host.isGradesModalOpen();
    const previewOpen = host.isPreviewModalOpen();
    const previewAsm = host.previewAssessment();
    const editorOpen = host.isAssessmentEditorOpen();
    const activeAsm = host.activeAssessment();
    const editorTab = editorActiveTab();
    const editingQId = host.editingQuestionId();
    const unitModal = host.isUnitModalOpen();
    const editUnitModal = host.isEditUnitModalOpen();
    const editUnitId = host.editUnitForm()?.id || null;
    const lecModal = host.isLectureModalOpen();
    const lecFormUnitId = host.lectureForm()?.unitId || null;
    const editLecModal = host.isEditLectureModalOpen();
    const editLecForm = host.editLectureForm();
    const createAsmOpen = host.isCreateAssessmentModalOpen();
    const createAsmUnitId = host.activeUnitForAssessment()?.id || null;

    if (!initialized) return;

    reloadState.saveViewState<ICurriculumStudioReloadSnapshot>(VIEW_KEY, {
      visibleLecturesByUnit: visibleLectures,
      visibleAssessmentsByUnit: visibleAssessments,
      isStudentPreviewOpen: studentPreview,
      isGradesModalOpen: gradesModal,
      previewAssessmentId: previewOpen && previewAsm?.id ? previewAsm.id : pendingPreviewId,
      editor:
        editorOpen && activeAsm?.id
          ? { assessmentId: activeAsm.id, tab: editorTab, editingQuestionId: editingQId }
          : pendingEditor,
      isUnitModalOpen: unitModal,
      isEditUnitModalOpen: editUnitModal || Boolean(pendingEditUnitId),
      editUnitId: editUnitModal ? editUnitId : pendingEditUnitId,
      isLectureModalOpen: lecModal || Boolean(pendingLectureUnitId),
      lectureUnitId: lecModal ? lecFormUnitId : pendingLectureUnitId,
      isEditLectureModalOpen: editLecModal || Boolean(pendingEditLecture),
      editLectureUnitId: editLecModal ? (editLecForm?.unitId || null) : (pendingEditLecture?.unitId ?? null),
      editLectureId: editLecModal ? (editLecForm?.id || null) : (pendingEditLecture?.lectureId ?? null),
      isCreateAssessmentModalOpen: createAsmOpen || Boolean(pendingCreateAsmUnitId),
      createAssessmentUnitId: createAsmOpen ? createAsmUnitId : pendingCreateAsmUnitId
    });
  });

  // Save debounced create-unit & create-lecture drafts when open
  effect(() => {
    const open = host.isUnitModalOpen();
    const form = host.unitForm();
    if (!initialized) return;
    if (open) reloadState.scheduleDraftSave(UNIT_DRAFT_KEY, form);
    else reloadState.clearDraft(UNIT_DRAFT_KEY);
  });

  effect(() => {
    const open = host.isLectureModalOpen();
    const form = host.lectureForm();
    if (!initialized) return;
    if (open) reloadState.scheduleDraftSave(LECTURE_DRAFT_KEY, form);
    else if (!pendingLectureUnitId) reloadState.clearDraft(LECTURE_DRAFT_KEY);
  });

  // Replay async unit-dependent modals once units arrive
  effect(() => {
    const units = host.units() || [];
    if (!units.length) return;

    if (pendingEditUnitId) {
      const unit = units.find((u) => u.id === pendingEditUnitId);
      if (unit) {
        pendingEditUnitId = null;
        host.openEditUnitModal(unit);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingLectureUnitId) {
      const unit = units.find((u) => u.id === pendingLectureUnitId);
      if (unit) {
        pendingLectureUnitId = null;
        host.openLectureModal(unit);
        const draft = reloadState.readReloadDraft<Record<string, unknown>>(LECTURE_DRAFT_KEY);
        if (draft) host.lectureForm.set({ ...host.lectureForm(), ...draft, unitId: unit.id });
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingEditLecture) {
      const unit = units.find((u) => u.id === pendingEditLecture!.unitId);
      const lec = unit?.lectures?.find((l) => l.id === pendingEditLecture!.lectureId);
      if (unit && lec) {
        pendingEditLecture = null;
        host.openEditLectureModal(unit, lec);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingCreateAsmUnitId) {
      const unit = units.find((u) => u.id === pendingCreateAsmUnitId);
      if (unit) {
        pendingCreateAsmUnitId = null;
        host.openCreateAssessmentModal(unit);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingPreviewId || pendingEditor) {
      const allAssessments = units.flatMap((u) => u.assessments || []);
      if (pendingPreviewId) {
        const asm = allAssessments.find((a) => a.id === pendingPreviewId);
        if (asm) {
          pendingPreviewId = null;
          host.openPreviewModal(toAssessmentItemFn(asm));
          scrollRestoration.notifyDynamicViewRestored();
        }
      }
      if (pendingEditor) {
        const asm = allAssessments.find((a) => a.id === pendingEditor!.assessmentId);
        if (asm) {
          const target = pendingEditor;
          pendingEditor = null;
          pendingEditorPostOpen = {
            assessmentId: asm.id,
            editingQuestionId: target.editingQuestionId
          };
          host.openAssessmentEditor(asm, target.tab);
        }
      }
    }
  });

  // Apply post-open editor question selection AFTER ViewTransition updates signals
  effect(() => {
    const post = pendingEditorPostOpen;
    const open = host.isAssessmentEditorOpen();
    const active = host.activeAssessment();
    if (!post || !open || !active || active.id !== post.assessmentId) return;
    pendingEditorPostOpen = null;
    if (post.editingQuestionId && !host.editingQuestionId()) {
      const q = (active.questions || []).find((item: any) => item.id === post.editingQuestionId);
      if (q) host.editQuestion(q);
    }
    scrollRestoration.notifyDynamicViewRestored();
  });
}
