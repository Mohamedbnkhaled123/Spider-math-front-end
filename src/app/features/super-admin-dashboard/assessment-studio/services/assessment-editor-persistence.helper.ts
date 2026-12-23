import { Subscription } from 'rxjs';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentItem } from '../assessment-studio.models';
import {
  AssessmentStudioService,
  ISkippedQuestionReport
} from './assessment-studio.service';

export const AUTO_PERSIST_WAIT_TIMEOUT_MS = 25_000;

export interface AutoPersistSettledResult {
  readonly ok: boolean;
  readonly assessmentId?: string;
  readonly status?: number;
  readonly error?: unknown;
}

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
  readonly reconcileServerQuestionIds: (
    assessmentId: string,
    serverQuestions: any[],
    skippedIndices?: ReadonlySet<number>
  ) => void;
  readonly onSyncItem?: (asm: AssessmentItem) => void;
  readonly onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  readonly onSavedSuccess: (savedAsm: AssessmentItem, wasRegrade: boolean) => void;
  readonly updateServerUpdatedAt?: (assessmentId: string, updatedAt: string) => void;
  readonly markClean?: () => void;
  getAutoPersistSub: () => Subscription | null;
  setAutoPersistSub: (sub: Subscription | null) => void;
  getAutoPersistAssessmentId?: () => string | null;
  setAutoPersistAssessmentId?: (id: string | null) => void;
  getPendingAutoPersistAsm?: () => AssessmentItem | null;
  setPendingAutoPersistAsm?: (asm: AssessmentItem | null) => void;
  getOnAutoPersistSettled?: () => ((res: AutoPersistSettledResult) => void) | null;
  setOnAutoPersistSettled?: (cb: ((res: AutoPersistSettledResult) => void) | null) => void;
  setAutoPersistWaitTimer?: (timer: ReturnType<typeof setTimeout> | null) => void;
}

export function formatPartialSaveWarning(
  savedCount: number,
  skipped: readonly ISkippedQuestionReport[],
  isAr: boolean
): string {
  const details = skipped
    .slice(0, 3)
    .map((s) => `${isAr ? 'س' : 'Q'}${s.order}: ${s.reason}`)
    .join(' — ');
  const moreSuffix =
    skipped.length > 3
      ? isAr
        ? ` (+${skipped.length - 3} أخرى)`
        : ` (+${skipped.length - 3} more)`
      : '';
  if (isAr) {
    return `تم حفظ ${savedCount} سؤال بنجاح، وتم استبعاد ${skipped.length} سؤال لوجود مشكلة به (${details}${moreSuffix}). يمكنك إصلاحه وإعادة الحفظ أو إغلاق النافذة.`;
  }
  return `Saved ${savedCount} questions successfully, skipped ${skipped.length} invalid question(s) (${details}${moreSuffix}). You can fix and save again or close the window.`;
}

export function runAutoPersistAssessment(
  api: AssessmentStudioService,
  draftService: AssessmentDraftService,
  host: EditorPersistenceHost,
  asm: AssessmentItem
): void {
  if (host.isSaving() || !asm?.id || asm.id === 'new_assessment_draft') return;
  if (!(asm.titleAr || asm.titleEn || '').trim() || !asm.questions?.length) return;

  // Serialize background PATCH requests so an older in-flight PATCH can never race or overwrite a newer edit
  const existingSub = host.getAutoPersistSub();
  if (existingSub && !existingSub.closed) {
    host.setPendingAutoPersistAsm?.(asm);
    return;
  }

  const payload = api.buildUpdatePayload(asm, host.isArabic(), true);
  let syncDone = false;
  host.setAutoPersistAssessmentId?.(asm.id);
  const sub = api.patchAssessment(asm.id, payload, false).subscribe({
    next: (res) => {
      syncDone = true;
      host.setAutoPersistSub(null);
      host.setAutoPersistAssessmentId?.(null);
      host.setAutoPersistWaitTimer?.(null);
      api.invalidateAllCaches?.();
      draftService.lastSavedTimestamp.set(Date.now());
      const freshUpdatedAt = res?.data?.updatedAt
        ? new Date(res.data.updatedAt).toISOString()
        : null;
      if (freshUpdatedAt) {
        host.updateServerUpdatedAt?.(asm.id, freshUpdatedAt);
      }
      const skipped = Array.isArray(res?.skipped_questions) ? res.skipped_questions : [];
      const skippedIndices =
        skipped.length > 0 ? new Set<number>(skipped.map((s) => s.index)) : undefined;
      if (!host.isDestroyed() && Array.isArray(res?.data?.questions)) {
        host.reconcileServerQuestionIds(asm.id, res.data.questions, skippedIndices);
      }
      if (skipped.length > 0 && res?.data && (res.data._id || res.data.id) && !host.activeAssessment()) {
        host.onSyncItem?.(api.mapDocToAssessmentItem(res.data));
      }

      const settledCb = host.getOnAutoPersistSettled?.() ?? null;
      if (settledCb) {
        host.setOnAutoPersistSettled?.(null);
        host.setPendingAutoPersistAsm?.(null);
        settledCb({ ok: true, assessmentId: asm.id });
        return;
      }

      const queuedAsm = host.getPendingAutoPersistAsm?.() ?? null;
      if (queuedAsm && !host.isDestroyed() && !host.isSaving()) {
        host.setPendingAutoPersistAsm?.(null);
        const latestActive = host.activeAssessment();
        const nextToPersist =
          latestActive && latestActive.id === queuedAsm.id
            ? latestActive
            : freshUpdatedAt
              ? { ...queuedAsm, updatedAt: freshUpdatedAt }
              : queuedAsm;
        runAutoPersistAssessment(api, draftService, host, nextToPersist);
        return;
      }

      host.markClean?.();
      if (skipped.length === 0 && (host.isDestroyed() || !host.hasUnsavedComposerInput())) {
        draftService.deleteDraft(asm.id).catch(() => {});
      }
    },
    error: (err) => {
      syncDone = true;
      host.setAutoPersistSub(null);
      host.setAutoPersistAssessmentId?.(null);
      host.setAutoPersistWaitTimer?.(null);
      host.setPendingAutoPersistAsm?.(null);
      const settledCb = host.getOnAutoPersistSettled?.() ?? null;
      if (settledCb) {
        host.setOnAutoPersistSettled?.(null);
        settledCb({ ok: false, assessmentId: asm.id, status: err?.status, error: err });
        return;
      }
      if (err?.status === 409) {
        const msg = api.extractHttpError(
          err,
          host.isArabic()
            ? 'تم حفظ تعديل أحدث لهذا الاختبار. يرجى تحديث النافذة قبل التعديل.'
            : 'A newer version of this assessment was saved. Please refresh before editing.',
          host.isArabic()
        );
        host.onToast({ text: msg, type: 'warning' });
      }
    }
  });
  if (!syncDone && !sub.closed) host.setAutoPersistSub(sub);
  else host.setAutoPersistAssessmentId?.(null);
}

function executeManualSavePatch(
  api: AssessmentStudioService,
  draftService: AssessmentDraftService,
  host: EditorPersistenceHost
): void {
  const currentAsm = host.activeAssessment();
  if (!currentAsm || host.isDestroyed()) {
    host.setSaving(false);
    return;
  }

  const isAr = host.isArabic();
  const validation = api.validateAssessmentBeforeSave(currentAsm, isAr);
  if (validation) {
    host.setSaving(false);
    host.setEditorError(validation.error);
    host.setEditorActiveTab(validation.tab);
    host.onToast({ text: validation.error, type: 'error' });
    return;
  }

  let payload: Record<string, any>;
  try {
    payload = api.buildUpdatePayload(currentAsm, isAr, false);
  } catch {
    host.setSaving(false);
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
      api.invalidateAllCaches();
      const freshUpdatedAt = res?.data?.updatedAt
        ? new Date(res.data.updatedAt).toISOString()
        : null;
      const savedItem =
        res?.data && (res.data._id || res.data.id)
          ? api.mapDocToAssessmentItem(res.data)
          : freshUpdatedAt
            ? { ...currentAsm, updatedAt: freshUpdatedAt }
            : currentAsm;
      const skipped = Array.isArray(res?.skipped_questions) ? res.skipped_questions : [];

      if (skipped.length > 0) {
        if (freshUpdatedAt) {
          host.updateServerUpdatedAt?.(currentAsm.id, freshUpdatedAt);
        }
        const skippedIndices = new Set<number>(skipped.map((s) => s.index));
        if (!host.isDestroyed() && Array.isArray(res?.data?.questions)) {
          host.reconcileServerQuestionIds(currentAsm.id, res.data.questions, skippedIndices);
        }
        host.onSyncItem?.(savedItem);
        const savedCount = res?.saved_questions_count ?? savedItem.questions.length;
        const warningMsg = formatPartialSaveWarning(savedCount, skipped, isAr);
        host.setEditorActiveTab('QUESTIONS');
        host.setEditorError(warningMsg);
        host.onToast({ text: warningMsg, type: 'warning' });
        return;
      }

      host.markClean?.();
      host.setClosingFromExplicitSave(true);
      host.closeEditor();
      host.setClosingFromExplicitSave(false);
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

export function runSaveAssessmentEditor(
  api: AssessmentStudioService,
  draftService: AssessmentDraftService,
  host: EditorPersistenceHost
): void {
  if (host.isSaving() || !host.activeAssessment()) return;
  host.setPendingAutoPersistAsm?.(null);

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

  // Wait for any in-flight background autoPersist PATCH for THIS assessment to settle so we
  // capture its fresh updatedAt & server question IDs instead of racing into an HTTP 409.
  const inFlightSub = host.getAutoPersistSub();
  const inFlightId = host.getAutoPersistAssessmentId?.() ?? null;
  const isSameAssessmentInFlight = inFlightId === null || inFlightId === currentAsm.id;
  if (inFlightSub && !inFlightSub.closed && isSameAssessmentInFlight && host.setOnAutoPersistSettled) {
    host.setSaving(true);
    const waitTimer = setTimeout(() => {
      host.setAutoPersistWaitTimer?.(null);
      host.setOnAutoPersistSettled?.(null);
      if (host.isDestroyed() || host.activeAssessment()?.id !== currentAsm.id) return;
      host.setSaving(false);
      const timeoutMsg = isAr
        ? 'انتهت مهلة انتظار الحفظ التلقائي السابق. يرجى المحاولة مرة أخرى بعد قليل.'
        : 'Timed out waiting for the previous background save. Please try saving again shortly.';
      host.setEditorError(timeoutMsg);
      host.onToast({ text: timeoutMsg, type: 'error' });
    }, AUTO_PERSIST_WAIT_TIMEOUT_MS);
    host.setAutoPersistWaitTimer?.(waitTimer);
    host.setOnAutoPersistSettled((result) => {
      host.setAutoPersistWaitTimer?.(null);
      if (host.isDestroyed() || host.activeAssessment()?.id !== currentAsm.id) {
        host.setSaving(false);
        return;
      }
      if (!result.ok && result.status === 409 && (!result.assessmentId || result.assessmentId === currentAsm.id)) {
        host.setSaving(false);
        const msg = api.extractHttpError(
          result.error,
          isAr
            ? 'تم حفظ تعديل أحدث لهذا الاختبار بالفعل. يرجى تحديث النافذة قبل الحفظ لتجنب فقدان التعديلات الأحدث.'
            : 'A newer version of this assessment was saved. Please refresh before saving.',
          isAr
        );
        host.setEditorError(msg);
        host.onToast({ text: msg, type: 'error' });
        return;
      }
      executeManualSavePatch(api, draftService, host);
    });
    return;
  }

  executeManualSavePatch(api, draftService, host);
}
