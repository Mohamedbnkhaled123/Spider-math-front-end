import { IAdminAssessmentQuestion, IAssessmentExtractionSource, ICachedFileSession } from '@core/models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { AssessmentItem } from '../assessment-studio.models';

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
  result: ISliceResult
): AssessmentItem | null {
  q.questionImageUrl = result.imageUrl;
  if (!asm) return null;
  return {
    ...asm,
    questions: asm.questions.map((item) =>
      item.id === q.id ? { ...item, questionImageUrl: result.imageUrl } : item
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
