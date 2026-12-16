import { effect } from '@angular/core';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AssessmentAdminItem, UnitPackageAdminItem } from './curriculum-studio.models';
import { AssessmentItem } from '../assessment-studio/assessment-studio.models';

export interface ICurriculumStudioReloadSnapshot {
  readonly visibleLecturesByUnit?: Record<string, number>;
  readonly visibleAssessmentsByUnit?: Record<string, number>;
  readonly isStudentPreviewOpen?: boolean;
  readonly previewAssessmentId?: string | null;
  readonly editor?: {
    readonly assessmentId: string;
    readonly tab: 'SETTINGS' | 'QUESTIONS';
    readonly editingQuestionId: string | null;
  } | null;
  readonly isUnitModalOpen?: boolean;
  readonly isEditUnitModalOpen?: boolean;
  readonly editUnitId?: string | null;
  readonly isCreateAssessmentModalOpen?: boolean;
  readonly createAssessmentUnitId?: string | null;
}

export interface ICurriculumStudioReloadHost {
  readonly units: () => UnitPackageAdminItem[];
  readonly visibleLecturesByUnit: { (): Record<string, number>; set: (v: Record<string, number>) => void };
  readonly visibleAssessmentsByUnit: { (): Record<string, number>; set: (v: Record<string, number>) => void };
  readonly isStudentPreviewOpen: { (): boolean; set: (v: boolean) => void };
  readonly isPreviewModalOpen: () => boolean;
  readonly previewAssessment: () => AssessmentItem | null;
  readonly isAssessmentEditorOpen: () => boolean;
  readonly activeAssessment: () => AssessmentAdminItem | null;
  readonly editingQuestionId: () => string | null;
  readonly isUnitModalOpen: { (): boolean; set: (v: boolean) => void };
  readonly isEditUnitModalOpen: () => boolean;
  readonly unitForm: { (): any; set: (v: any) => void };
  readonly editUnitForm: { (): any; set: (v: any) => void };
  readonly isCreateAssessmentModalOpen: () => boolean;
  readonly activeUnitForAssessment: () => UnitPackageAdminItem | null;
  readonly newAssessmentForm: { (): any; set: (v: any) => void };
  openPreviewModal(asm: AssessmentItem): void;
  openAssessmentEditor(asm: AssessmentAdminItem, tab?: 'SETTINGS' | 'QUESTIONS'): void;
  openEditUnitModal(unit: UnitPackageAdminItem): void;
  openCreateAssessmentModal(unit: UnitPackageAdminItem): void;
  editQuestion(q: any): void;
}

const VIEW_KEY = 'admin_curriculum_studio';
const UNIT_DRAFT_KEY = 'admin_curriculum_unit_draft';

/**
 * Connects CurriculumStudioComponent to UiReloadStateService + ScrollRestorationService
 * for exact reload restoration of expanded "See More" sections, modals, and unit drafts.
 */
export function bindCurriculumStudioReloadState(
  host: ICurriculumStudioReloadHost,
  editorActiveTab: () => 'SETTINGS' | 'QUESTIONS',
  toAssessmentItemFn: (asm: AssessmentAdminItem) => AssessmentItem,
  reloadState: UiReloadStateService,
  scrollRestoration: ScrollRestorationService
): void {
  const saved = reloadState.readReloadViewState<ICurriculumStudioReloadSnapshot>(VIEW_KEY);
  let pendingEditor = saved?.editor ?? null;
  let pendingPreviewId = saved?.previewAssessmentId ?? null;
  let pendingEditUnitId = saved?.isEditUnitModalOpen ? (saved.editUnitId ?? null) : null;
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
    if (saved.isUnitModalOpen) {
      host.isUnitModalOpen.set(true);
      const draft = reloadState.readReloadDraft<Record<string, unknown>>(UNIT_DRAFT_KEY);
      if (draft) host.unitForm.set({ ...host.unitForm(), ...draft });
      scrollRestoration.notifyDynamicViewRestored();
    }
  }
  initialized = true;

  // Save state snapshot whenever key curriculum studio UI state changes
  effect(() => {
    const visibleLectures = host.visibleLecturesByUnit();
    const visibleAssessments = host.visibleAssessmentsByUnit();
    const studentPreview = host.isStudentPreviewOpen();
    const previewOpen = host.isPreviewModalOpen();
    const previewAsm = host.previewAssessment();
    const editorOpen = host.isAssessmentEditorOpen();
    const activeAsm = host.activeAssessment();
    const editorTab = editorActiveTab();
    const editingQId = host.editingQuestionId();
    const unitModal = host.isUnitModalOpen();
    const editUnitModal = host.isEditUnitModalOpen();
    const editUnitId = host.editUnitForm()?.id || null;
    const createAsmOpen = host.isCreateAssessmentModalOpen();
    const createAsmUnitId = host.activeUnitForAssessment()?.id || null;

    if (!initialized) return;

    reloadState.saveViewState<ICurriculumStudioReloadSnapshot>(VIEW_KEY, {
      visibleLecturesByUnit: visibleLectures,
      visibleAssessmentsByUnit: visibleAssessments,
      isStudentPreviewOpen: studentPreview,
      previewAssessmentId: previewOpen && previewAsm?.id ? previewAsm.id : null,
      editor:
        editorOpen && activeAsm?.id
          ? {
              assessmentId: activeAsm.id,
              tab: editorTab,
              editingQuestionId: editingQId
            }
          : null,
      isUnitModalOpen: unitModal,
      isEditUnitModalOpen: editUnitModal,
      editUnitId: editUnitModal ? editUnitId : null,
      isCreateAssessmentModalOpen: createAsmOpen,
      createAssessmentUnitId: createAsmOpen ? createAsmUnitId : null
    });
  });

  // Save debounced create-unit draft when unit modal is open
  effect(() => {
    const open = host.isUnitModalOpen();
    const form = host.unitForm();
    if (!initialized) return;
    if (open) {
      reloadState.scheduleDraftSave(UNIT_DRAFT_KEY, form);
    } else {
      reloadState.clearDraft(UNIT_DRAFT_KEY);
    }
  });

  // Replay async unit-dependent modals as soon as units arrive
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
          host.openAssessmentEditor(asm, target.tab);
          if (target.editingQuestionId && !host.editingQuestionId()) {
            const q = (host.activeAssessment()?.questions || []).find(
              (item: any) => item.id === target.editingQuestionId
            );
            if (q) host.editQuestion(q);
          }
          scrollRestoration.notifyDynamicViewRestored();
        }
      }
    }
  });
}
