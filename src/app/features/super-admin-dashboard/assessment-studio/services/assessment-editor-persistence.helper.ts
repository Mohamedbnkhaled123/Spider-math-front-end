import { Subscription } from 'rxjs';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentItem } from '../assessment-studio.models';
import { AssessmentStudioService } from './assessment-studio.service';

export interface EditorPersistenceHost {
  readonly isDestroyed: () => boolean;
  readonly isArabic: () => boolean;
  readonly isSaving: () => boolean;
  readonly setSaving: (v: boolean) => void;
  readonly setClosingFromExplicitSave: (v: boolean) => void;
  readonly activeAssessment: () => AssessmentItem | null;
  readonly autoRegradeWarning: () => boolean;
  readonly hasUnsavedComposerInput: () => boolean;
  readonly editingQuestionId: () => string | null;
  readonly saveQuestionWithoutPersist: () => boolean;
  readonly clearTransientOverlays: () => void;
  readonly setEditorError: (msg: string | null) => void;
  readonly setEditorActiveTab: (tab: 'SETTINGS' | 'QUESTIONS') => void;
  readonly closeEditor: () => void;
  readonly reconcileServerQuestionIds: (assessmentId: string, serverQuestions: any[]) => void;
  readonly onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  readonly onSavedSuccess: (savedAsm: AssessmentItem, wasRegrade: boolean) => void;
  getAutoPersistSub: () => Subscription | null;
  setAutoPersistSub: (sub: Subscription | null) => void;
}

export function runAutoPersistAssessment(
  api: AssessmentStudioService,
  draftService: AssessmentDraftService,
  host: EditorPersistenceHost,
  asm: AssessmentItem
): void {
  if (host.isSaving() || !asm?.id || asm.id === 'new_assessment_draft') return;
  if (!(asm.titleAr || asm.titleEn || '').trim() || !asm.questions?.length) return;
  host.getAutoPersistSub()?.unsubscribe();
  host.setAutoPersistSub(null);

  const payload = api.buildUpdatePayload(asm, host.isArabic(), true);
  let syncDone = false;
  const sub = api.patchAssessment(asm.id, payload, false).subscribe({
    next: (res) => {
      syncDone = true;
      host.setAutoPersistSub(null);
      draftService.lastSavedTimestamp.set(Date.now());
      if (!host.isDestroyed() && Array.isArray(res?.data?.questions)) {
        host.reconcileServerQuestionIds(asm.id, res.data.questions);
      }
      if (host.isDestroyed() || !host.hasUnsavedComposerInput()) {
        draftService.deleteDraft(asm.id).catch(() => {});
      }
    },
    error: () => {
      syncDone = true;
      host.setAutoPersistSub(null);
    }
  });
  if (!syncDone && !sub.closed) host.setAutoPersistSub(sub);
}

export function runSaveAssessmentEditor(
  api: AssessmentStudioService,
  draftService: AssessmentDraftService,
  host: EditorPersistenceHost
): void {
  if (host.isSaving() || !host.activeAssessment()) return;
  host.getAutoPersistSub()?.unsubscribe();
  host.setAutoPersistSub(null);

  if (host.editingQuestionId() || host.hasUnsavedComposerInput()) {
    if (!host.saveQuestionWithoutPersist()) return;
  }
  const currentAsm = host.activeAssessment();
  if (!currentAsm) return;

  host.clearTransientOverlays();
  host.setEditorError(null);

  const isAr = host.isArabic();
  const validation = api.validateAssessmentBeforeSave(currentAsm, isAr);
  if (validation) {
    host.setEditorError(validation.error);
    host.setEditorActiveTab(validation.tab);
    host.onToast({ text: validation.error, type: 'error' });
    return;
  }

  let payload: Record<string, any>;
  try {
    payload = api.buildUpdatePayload(currentAsm, isAr, false);
  } catch {
    const msg = isAr ? 'خطأ في معالجة بيانات الامتحان' : 'Failed to process assessment data';
    host.setEditorError(msg);
    host.onToast({ text: msg, type: 'error' });
    return;
  }

  const wasRegrade = host.autoRegradeWarning();
  host.setSaving(true);
  api.patchAssessment(currentAsm.id, payload, true).subscribe({
    next: (res) => {
      host.setSaving(false);
      host.setClosingFromExplicitSave(true);
      host.closeEditor();
      host.setClosingFromExplicitSave(false);
      api.invalidateAllCaches();
      const savedItem =
        res?.data && (res.data._id || res.data.id)
          ? api.mapDocToAssessmentItem(res.data)
          : currentAsm;
      host.onSavedSuccess(savedItem, wasRegrade);
      draftService.deleteDraft(currentAsm.id).catch(() => {});
    },
    error: (err) => {
      host.setSaving(false);
      const msg = api.extractHttpError(
        err,
        isAr ? 'تعذر الحفظ. راجع البيانات.' : 'Failed to save. Check data.',
        isAr
      );
      host.setEditorError(msg);
      host.onToast({ text: msg, type: 'error' });
    }
  });
}
