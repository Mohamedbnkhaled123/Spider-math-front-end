import { AcademicTermCode, CurriculumCode, IAdminAssessmentQuestion } from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';

export function buildEditorSettingsFormValue(asm: AssessmentItem): AssessmentSettingsFormValue {
  return {
    assessmentType: (asm.assessmentType as any) || 'QUIZ',
    titleAr: asm.titleAr || '',
    titleEn: asm.titleEn || '',
    curriculum: asm.curriculum,
    gradeLevel: asm.gradeLevel,
    term: asm.term,
    unitPackageId: asm.unitId || null,
    lectureId: asm.lectureId || null,
    durationMinutes: asm.durationMinutes || 45,
    isMultiModule: !!asm.isMultiModule,
    module1TimeMinutes: asm.module1TimeMinutes ?? 35,
    module2TimeMinutes: asm.module2TimeMinutes ?? 35,
    passPercentage: asm.passPercentage ?? 60,
    maxAttempts: asm.maxAttempts ?? 1,
    isScheduled: !!asm.isScheduled,
    availableFrom: asm.availableFrom || null,
    availableUntil: asm.availableUntil || null,
    calculatorType: asm.calculatorType || 'NONE',
    referenceSheetUrl: asm.referenceSheetUrl || null,
    isPlacementTest: !!asm.isPlacementTest,
    isFree: asm.assessmentType === 'HOMEWORK' || asm.type === 'HOMEWORK' ? false : !!asm.isFree,
    requiresTeacherReview: !!asm.requiresTeacherReview,
    requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
    delayedAnswerReveal: !!asm.delayedAnswerReveal,
    answersRevealedManually: !!asm.answersRevealedManually,
    hideYoutubeSolutionInput: !!asm.hideYoutubeSolutionInput,
    hideQuestionImageInput: !!asm.hideQuestionImageInput,
    xpReward: asm.xpReward ?? null
  };
}

export function applySettingsToAssessment(
  asm: AssessmentItem,
  next: AssessmentSettingsFormValue
): AssessmentItem {
  return {
    ...asm,
    titleAr: next.titleAr,
    titleEn: next.titleEn,
    curriculum: next.curriculum,
    gradeLevel: next.gradeLevel,
    term: next.term,
    lectureId: next.lectureId,
    durationMinutes: next.durationMinutes,
    isMultiModule: next.isMultiModule,
    module1TimeMinutes: next.module1TimeMinutes,
    module2TimeMinutes: next.module2TimeMinutes,
    passPercentage: next.passPercentage,
    maxAttempts: next.maxAttempts,
    isScheduled: next.isScheduled,
    availableFrom: next.availableFrom,
    availableUntil: next.availableUntil,
    calculatorType: next.calculatorType,
    referenceSheetUrl: next.referenceSheetUrl,
    isPlacementTest: next.isPlacementTest,
    isFree: next.assessmentType === 'HOMEWORK' ? false : !!next.isFree,
    requiresTeacherReview: next.requiresTeacherReview,
    requiresPassToUnlockNext: next.requiresPassToUnlockNext !== false,
    delayedAnswerReveal: !!next.delayedAnswerReveal,
    answersRevealedManually: next.answersRevealedManually ?? asm.answersRevealedManually ?? false,
    hideYoutubeSolutionInput: !!next.hideYoutubeSolutionInput,
    hideQuestionImageInput: !!next.hideQuestionImageInput,
    xpReward: next.xpReward ?? null
  };
}

export function findAdjacentQuestionIndexInScope(
  questions: readonly IAdminAssessmentQuestion[],
  fromIndex: number,
  direction: -1 | 1,
  isMultiModule: boolean
): number {
  if (fromIndex < 0 || fromIndex >= questions.length) return -1;
  if (!isMultiModule) {
    const target = fromIndex + direction;
    return target >= 0 && target < questions.length ? target : -1;
  }
  const moduleKey: 1 | 2 = questions[fromIndex].moduleIndex === 2 ? 2 : 1;
  for (let i = fromIndex + direction; i >= 0 && i < questions.length; i += direction) {
    if ((questions[i].moduleIndex === 2 ? 2 : 1) === moduleKey) {
      return i;
    }
  }
  return -1;
}

export function swapQuestionsAndReindex(
  questions: readonly IAdminAssessmentQuestion[],
  fromIndex: number,
  toIndex: number
): IAdminAssessmentQuestion[] | null {
  const list = [...questions];
  const current = list[fromIndex];
  const target = list[toIndex];
  if (!current || !target) return null;
  list[fromIndex] = target;
  list[toIndex] = current;
  return list.map((item, idx) => ({ ...item, order: idx + 1 }));
}

export function buildExtractedQuestionsAssessment(
  asm: AssessmentItem,
  extractedQuestions: readonly IAdminAssessmentQuestion[],
  moduleFilterTab: 'ALL' | 1 | 2,
  newQuestionModuleIndex: 1 | 2
): {
  updatedAsm: AssessmentItem;
  formatted: IAdminAssessmentQuestion[];
} {
  const currentQuestions = asm.questions || [];
  const defaultMod: 1 | 2 =
    asm.isMultiModule && (moduleFilterTab === 2 || newQuestionModuleIndex === 2) ? 2 : 1;
  const formatted: IAdminAssessmentQuestion[] = extractedQuestions.map((q, idx) => ({
    ...q,
    order: currentQuestions.length + idx + 1,
    moduleIndex: (asm.isMultiModule
      ? q.moduleIndex === 2
        ? 2
        : q.moduleIndex === 1
          ? 1
          : defaultMod
      : 1) as 1 | 2
  }));

  const updatedQuestions = [...currentQuestions, ...formatted];
  const hasEssay = updatedQuestions.some(
    (q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO'
  );
  return {
    formatted,
    updatedAsm: {
      ...asm,
      questions: updatedQuestions,
      requiresTeacherReview: hasEssay ? true : asm.requiresTeacherReview,
      totalPoints: updatedQuestions.reduce((sum, q) => sum + (q.points || 1), 0)
    }
  };
}

export function buildAssessmentDraftPayload(
  asm: AssessmentItem,
  composerSnapshot: AssessmentDraft['composerSnapshot'],
  scope?: { curriculum: CurriculumCode; gradeLevel: string; term: AcademicTermCode | null },
  studioContext?: 'ASSESSMENT_STUDIO' | 'CURRICULUM_STUDIO'
): AssessmentDraft {
  const resolvedCurriculum = asm.curriculum || scope?.curriculum || 'EGYPTIAN';
  const resolvedGrade = asm.gradeLevel || scope?.gradeLevel || 'SEC_3';
  const resolvedTerm: AcademicTermCode | null = curriculumHasTerms(resolvedCurriculum, resolvedGrade)
    ? asm.term || scope?.term || 'TERM_1'
    : null;
  return {
    draftId: asm.id || 'new_assessment_draft',
    assessmentId: asm.id || null,
    draftType: 'EDIT',
    titleAr: asm.titleAr || '',
    titleEn: asm.titleEn || '',
    curriculum: resolvedCurriculum,
    gradeLevel: resolvedGrade,
    term: resolvedTerm,
    calculatorType: asm.calculatorType || 'NONE',
    referenceSheetUrl: asm.referenceSheetUrl || null,
    durationMinutes: asm.durationMinutes || 30,
    isMultiModule: !!asm.isMultiModule,
    module1TimeMinutes: asm.module1TimeMinutes ?? 35,
    module2TimeMinutes: asm.module2TimeMinutes ?? 35,
    passPercentage: asm.passPercentage ?? 60,
    maxAttempts: asm.maxAttempts ?? 1,
    isScheduled: !!asm.isScheduled,
    availableFrom: asm.availableFrom || null,
    availableUntil: asm.availableUntil || null,
    isPlacementTest: !!asm.isPlacementTest,
    isFree: asm.assessmentType === 'HOMEWORK' || asm.type === 'HOMEWORK' ? false : !!asm.isFree,
    requiresTeacherReview: !!asm.requiresTeacherReview,
    requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
    delayedAnswerReveal: !!asm.delayedAnswerReveal,
    answersRevealedManually: !!asm.answersRevealedManually,
    hideYoutubeSolutionInput: !!asm.hideYoutubeSolutionInput,
    hideQuestionImageInput: !!asm.hideQuestionImageInput,
    totalPoints: asm.totalPoints || (asm.questions || []).reduce((sum, q) => sum + (q.points || 1), 0),
    questions: asm.questions || [],
    composerSnapshot,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...(asm.unitId ? { unitId: asm.unitId } : {}),
    ...(asm.lectureId !== undefined ? { lectureId: asm.lectureId } : {}),
    ...(asm.type || asm.assessmentType ? { assessmentType: asm.type || asm.assessmentType } : {}),
    ...(studioContext ? { studioContext } : {})
  };
}

export function isLocalDraftNewerThanServer(
  draft: { updatedAt?: number } | undefined | null,
  serverUpdatedAt: string | null | undefined
): boolean {
  if (!draft) return false;
  if (!serverUpdatedAt) return true;
  const serverMs = new Date(serverUpdatedAt).getTime();
  if (!Number.isFinite(serverMs) || serverMs <= 0) return true;
  const draftMs = Number(draft.updatedAt) || 0;
  return draftMs > serverMs + 1000;
}

export function reconcileQuestionsWithServerIds(
  questions: readonly IAdminAssessmentQuestion[],
  serverQuestions: readonly any[],
  currentEditId: string | null,
  skippedIndices?: ReadonlySet<number>
): { updatedQuestions: IAdminAssessmentQuestion[]; nextEditId: string | null } {
  let nextEditId = currentEditId;
  let serverCursor = 0;
  const hasSkipped = Boolean(skippedIndices && skippedIndices.size > 0);
  const updatedQuestions = questions.map((q, idx) => {
    if (hasSkipped && skippedIndices!.has(idx)) {
      return q;
    }
    const matched = hasSkipped
      ? serverQuestions[serverCursor++]
      : serverQuestions.find((sq: any) => sq.order === q.order) || serverQuestions[idx];
    if (matched && (matched._id || matched.id)) {
      const newId = (matched._id || matched.id).toString();
      if (currentEditId === q.id && newId !== q.id) nextEditId = newId;
      return { ...q, id: newId };
    }
    return q;
  });
  return { updatedQuestions, nextEditId };
}
