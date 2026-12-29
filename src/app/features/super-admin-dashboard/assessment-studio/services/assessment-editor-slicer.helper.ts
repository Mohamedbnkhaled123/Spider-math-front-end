import { HttpClient } from '@angular/common/http';
import { IAdminAssessmentQuestion, IAssessmentExtractionSource, ICachedFileSession } from '@core/models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import {
  resolveExtractionSessionPageImage,
  resolveSessionPageSync,
  resolveSessionTotalPages
} from '../../../../shared/utils/extraction-page-renderer.util';
import { AssessmentItem } from '../assessment-studio.models';
import { AssessmentQuestionComposerStore } from './assessment-question-composer.store';

export interface EditorSlicerControllerHost {
  readonly composer: AssessmentQuestionComposerStore;
  readonly isDestroyed: () => boolean;
  readonly isArabic: () => boolean;
  readonly nextLoadToken: () => number;
  readonly getLoadToken: () => number;
  readonly getSession: () => ICachedFileSession | null;
  readonly getActiveAssessment: () => AssessmentItem | null;
  readonly updateSessionForActiveAssessment: (updater: (sess: ICachedFileSession) => ICachedFileSession) => void;
  readonly openAiExtractionFallback: () => void;
  readonly onAssessmentUpdated: (asm: AssessmentItem) => void;
  readonly onScrollComposerIntoView: () => void;
  readonly onTriggerDraftAutoSave: () => void;
  readonly onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
}

export function openEditorSlicerForTargetPage(
  host: EditorSlicerControllerHost,
  http: HttpClient,
  session: ICachedFileSession | null,
  requestedPage: number | null | undefined,
  initialBox: [number, number, number, number] | null
): void {
  if (!session) {
    host.openAiExtractionFallback();
    return;
  }

  const { composer } = host;
  const totalPages = resolveSessionTotalPages(session);
  const clampedPage = Math.max(
    1,
    Math.min(totalPages, Math.floor(requestedPage || session.pageNumber || 1))
  );
  const token = host.nextLoadToken();

  composer.manualSlicerPageNumber.set(clampedPage);
  composer.manualSlicerTotalPages.set(totalPages);
  composer.manualSlicerInitialBox2d.set(initialBox ? [...initialBox] : null);

  const syncSource = resolveSessionPageSync(session, clampedPage);
  if (syncSource) {
    composer.manualSlicerImageSource.set(syncSource);
    composer.isManualSlicerLoading.set(false);
    composer.isManualSlicerOpen.set(true);
    return;
  }

  composer.manualSlicerImageSource.set(null);
  composer.isManualSlicerLoading.set(true);
  composer.isManualSlicerOpen.set(true);

  void resolveExtractionSessionPageImage({
    session,
    pageNumber: clampedPage,
    http
  })
    .then((resolved) => {
      if (host.isDestroyed() || token !== host.getLoadToken() || !composer.isManualSlicerOpen()) return;
      if (resolved.downloadedPdfFile || resolved.totalPages !== session.totalPages) {
        host.updateSessionForActiveAssessment((prev) => ({
          ...prev,
          ...(resolved.downloadedPdfFile ? { file: resolved.downloadedPdfFile } : {}),
          totalPages: Math.max(prev.totalPages || 1, resolved.totalPages)
        }));
      }
      composer.manualSlicerTotalPages.set(resolved.totalPages);
      composer.manualSlicerPageNumber.set(resolved.pageNumber);
      composer.manualSlicerImageSource.set(resolved.source);
      composer.isManualSlicerLoading.set(false);
    })
    .catch(() => {
      if (host.isDestroyed() || token !== host.getLoadToken()) return;
      composer.isManualSlicerLoading.set(false);
      composer.isManualSlicerOpen.set(false);
      composer.manualSlicerImageSource.set(null);
      host.onToast({
        text: host.isArabic()
          ? 'تعذر تحميل صفحة المصدر للقص؛ يمكنك إعادة فتح الملف من نافذة الاستخراج.'
          : 'Could not load source page for cropping; please reopen the file in Extraction.',
        type: 'warning'
      });
      host.openAiExtractionFallback();
    });
}

export function openSlicerForExistingQuestionHelper(
  host: EditorSlicerControllerHost,
  http: HttpClient,
  q: IAdminAssessmentQuestion
): void {
  const sess = host.getSession();
  const targetPage = q.sourcePageNumber ?? sess?.pageNumber ?? 1;
  const total = resolveSessionTotalPages(sess);
  const box = q.sourceBox2d && (q.sourcePageNumber === targetPage || total === 1) ? q.sourceBox2d : null;
  host.composer.activeQuestionForSlicing.set(q);
  openEditorSlicerForTargetPage(host, http, sess, targetPage, box);
}

export function openSlicerForComposerHelper(
  host: EditorSlicerControllerHost,
  http: HttpClient
): void {
  const sess = host.getSession();
  const editingId = host.composer.editingQuestionId();
  const editingQ = editingId
    ? host.getActiveAssessment()?.questions.find((item) => item.id === editingId) || null
    : null;
  host.composer.activeQuestionForSlicing.set(editingQ);
  const sourcePage = host.composer.newQuestionSourcePageNumber() ?? editingQ?.sourcePageNumber ?? null;
  const targetPage = sourcePage ?? sess?.pageNumber ?? 1;
  const rawBox = host.composer.newQuestionSourceBox2d() ?? editingQ?.sourceBox2d ?? null;
  const total = resolveSessionTotalPages(sess);
  const box = rawBox && (sourcePage === targetPage || total === 1) ? rawBox : null;
  openEditorSlicerForTargetPage(host, http, sess, targetPage, box);
}

export function changeEditorSlicerPageHelper(
  host: EditorSlicerControllerHost,
  http: HttpClient,
  page: number
): void {
  const q = host.composer.activeQuestionForSlicing();
  const box = q?.sourceBox2d && q.sourcePageNumber === page ? q.sourceBox2d : null;
  openEditorSlicerForTargetPage(host, http, host.getSession(), page, box);
}

export function cancelEditorSlicerHelper(host: EditorSlicerControllerHost): void {
  host.nextLoadToken();
  host.composer.isManualSlicerOpen.set(false);
  host.composer.isManualSlicerLoading.set(false);
  host.composer.manualSlicerImageSource.set(null);
  host.composer.manualSlicerInitialBox2d.set(null);
  host.composer.activeQuestionForSlicing.set(null);
}

export function saveEditorManualSliceHelper(
  host: EditorSlicerControllerHost,
  result: ISliceResult
): void {
  const { composer } = host;
  const q = composer.activeQuestionForSlicing();
  const croppedPage = composer.manualSlicerPageNumber() ?? host.getSession()?.pageNumber ?? null;
  const nextBox = result.box_2d ? ([...result.box_2d] as [number, number, number, number]) : null;
  if (q) {
    if (composer.editingQuestionId() === q.id) {
      composer.newQuestionImageUrl.set(result.imageUrl);
      composer.newQuestionSourcePageNumber.set(croppedPage);
      composer.newQuestionSourceBox2d.set(nextBox);
    } else {
      const updatedAsm = applyManualSliceToAssessment(host.getActiveAssessment(), q, result, croppedPage);
      if (updatedAsm) host.onAssessmentUpdated(updatedAsm);
    }
  } else {
    composer.newQuestionImageUrl.set(result.imageUrl);
    composer.newQuestionSourcePageNumber.set(croppedPage);
    composer.newQuestionSourceBox2d.set(nextBox);
    host.onScrollComposerIntoView();
  }
  cancelEditorSlicerHelper(host);
  host.onTriggerDraftAutoSave();
  host.onToast({ text: host.isArabic() ? 'تم قص الصورة' : 'Image cropped', type: 'success' });
}

export interface ExtractionHydrationHost {
  readonly isDestroyed: () => boolean;
  readonly isEditorOpen: () => boolean;
  readonly activeAssessment: () => AssessmentItem | null;
  readonly getSessionsMap: () => Record<string, ICachedFileSession>;
  readonly setSessionForAssessment: (assessmentId: string, session: ICachedFileSession) => void;
}

export function hydrateExtractionSessionHelper(
  aiExtractionSessionService: AiExtractionSessionService,
  host: ExtractionHydrationHost,
  asm: AssessmentItem
): void {
  if (!asm?.id) return;
  const existingInMemory = host.getSessionsMap()[asm.id] || null;
  const syncFileRecord = aiExtractionSessionService.getSessionSync(asm.id);
  const localSyncSession =
    existingInMemory ||
    (syncFileRecord &&
    (syncFileRecord.fileName ||
      syncFileRecord.fileBlob ||
      syncFileRecord.fileBytes ||
      syncFileRecord.currentDataUrl ||
      syncFileRecord.remoteFileUrl)
      ? aiExtractionSessionService.toCachedFileSession(syncFileRecord)
      : null);

  const mergedSync = aiExtractionSessionService.mergeLocalAndRemoteSession(
    localSyncSession,
    asm.extractionSource
  );
  if (mergedSync) {
    host.setSessionForAssessment(asm.id, mergedSync);
  }

  if (!localSyncSession) {
    aiExtractionSessionService.getSession(asm.id).then((persisted) => {
      if (
        persisted &&
        (persisted.fileName ||
          persisted.fileBlob ||
          persisted.fileBytes ||
          persisted.currentDataUrl ||
          persisted.remoteFileUrl) &&
        !host.isDestroyed() &&
        host.isEditorOpen() &&
        host.activeAssessment()?.id === asm.id
      ) {
        const cached = aiExtractionSessionService.toCachedFileSession(persisted);
        const merged = aiExtractionSessionService.mergeLocalAndRemoteSession(
          cached,
          host.activeAssessment()?.extractionSource
        );
        if (merged) {
          host.setSessionForAssessment(asm.id, merged);
        }
      }
    });
  }
}

export function shouldRedirectSlicerToAiModal(sess: ICachedFileSession | null): boolean {
  return Boolean(sess && !sess.canvas && !sess.dataUrl && sess.fileType === 'pdf' && sess.remoteFileUrl);
}

export function applyManualSliceToAssessment(
  asm: AssessmentItem | null,
  q: IAdminAssessmentQuestion,
  result: ISliceResult,
  sourcePageNumber?: number | null
): AssessmentItem | null {
  const nextPage =
    typeof sourcePageNumber === 'number' && sourcePageNumber >= 1
      ? Math.floor(sourcePageNumber)
      : (q.sourcePageNumber ?? null);
  const nextBox = result.box_2d ? ([...result.box_2d] as [number, number, number, number]) : (q.sourceBox2d ?? null);
  q.questionImageUrl = result.imageUrl;
  q.sourcePageNumber = nextPage;
  q.sourceBox2d = nextBox;
  if (!asm) return null;
  return {
    ...asm,
    questions: asm.questions.map((item) =>
      item.id === q.id
        ? {
            ...item,
            questionImageUrl: result.imageUrl,
            sourcePageNumber: nextPage,
            sourceBox2d: nextBox
          }
        : item
    )
  };
}

export function buildExtractionSourceUpdate(
  asm: AssessmentItem,
  source: IAssessmentExtractionSource | null
): AssessmentItem {
  return { ...asm, extractionSource: source };
}

export function buildQuestionSaveUpdate(params: {
  asm: AssessmentItem;
  editId: string | null;
  builtFields: Omit<IAdminAssessmentQuestion, 'id' | 'order'>;
}): { updatedAsm: AssessmentItem; isMissingEditTarget: boolean } {
  const { asm, editId, builtFields } = params;
  let nextQuestions: IAdminAssessmentQuestion[];
  if (editId) {
    const idx = asm.questions.findIndex((q) => q.id === editId);
    if (idx === -1) {
      return { updatedAsm: asm, isMissingEditTarget: true };
    }
    nextQuestions = [...asm.questions];
    nextQuestions[idx] = { ...asm.questions[idx], ...builtFields };
  } else {
    const newQ: IAdminAssessmentQuestion = {
      id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      order: asm.questions.length + 1,
      ...builtFields
    };
    nextQuestions = [...asm.questions, newQ];
  }

  const hasAnyEssay = nextQuestions.some(
    (q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO'
  );
  return {
    isMissingEditTarget: false,
    updatedAsm: {
      ...asm,
      questions: nextQuestions,
      requiresTeacherReview: hasAnyEssay ? true : asm.requiresTeacherReview,
      totalPoints: nextQuestions.reduce((sum, q) => sum + (q.points || 1), 0)
    }
  };
}

export function buildQuestionDeleteUpdate(
  current: AssessmentItem,
  order: number
): { updatedAsm: AssessmentItem; deletedQuestion: IAdminAssessmentQuestion | undefined } {
  const deletedQuestion = current.questions.find((q) => q.order === order);
  const filtered = current.questions
    .filter((q) => q.order !== order)
    .map((q, idx) => ({ ...q, order: idx + 1 }));
  return {
    deletedQuestion,
    updatedAsm: {
      ...current,
      questions: filtered,
      totalPoints: filtered.reduce((sum, q) => sum + (q.points || 1), 0)
    }
  };
}

export function buildQuestionsBulkDeleteUpdate(
  current: AssessmentItem,
  questionIds: ReadonlySet<string>
): { updatedAsm: AssessmentItem; deletedIds: ReadonlySet<string>; deletedCount: number } {
  const deletedIds = new Set<string>();
  const remaining = current.questions.filter((q) => {
    if (questionIds.has(q.id)) {
      deletedIds.add(q.id);
      return false;
    }
    return true;
  });
  const reindexed = remaining.map((q, idx) => ({ ...q, order: idx + 1 }));
  return {
    deletedIds,
    deletedCount: deletedIds.size,
    updatedAsm: {
      ...current,
      questions: reindexed,
      totalPoints: reindexed.reduce((sum, q) => sum + (q.points || 1), 0)
    }
  };
}

export function prepareAssessmentEditorCopy(item: AssessmentItem): AssessmentItem {
  const copy: AssessmentItem = JSON.parse(JSON.stringify(item));
  copy.isScheduled = !!(copy.availableFrom || copy.availableUntil);
  copy.isMultiModule = !!copy.isMultiModule;
  copy.module1TimeMinutes = copy.module1TimeMinutes || 35;
  copy.module2TimeMinutes = copy.module2TimeMinutes || 35;
  return copy;
}

export function resolveModuleFilterAfterExtraction(
  isMultiModule: boolean,
  formatted: readonly IAdminAssessmentQuestion[],
  currentTab: 'ALL' | 1 | 2
): 'ALL' | 1 | 2 | null {
  if (!isMultiModule) return null;
  const hasM2 = formatted.some((q) => q.moduleIndex === 2);
  const hasM1 = formatted.some((q) => q.moduleIndex !== 2);
  if (hasM2 && hasM1) return 'ALL';
  if (hasM2 && currentTab === 1) return 2;
  if (hasM1 && !hasM2 && currentTab === 2) return 1;
  return null;
}
