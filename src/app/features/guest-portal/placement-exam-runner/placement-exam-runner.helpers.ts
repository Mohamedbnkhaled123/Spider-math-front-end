import { Observable } from 'rxjs';
import {
  AcademicTermCode,
  CurriculumCode,
  detectInternationalDivisionForGrade
} from '../../../core/constants/curriculum-tree.constant';
import {
  IPlacementQuestion,
  IPlacementTestResponse,
  ISubmitPlacementPayload,
  ISubmitPlacementResult
} from '../../../core/services/public-discovery.models';
import {
  ExamQuestionCardType,
  IExamQuestionOption
} from '../../../shared/components/exam-question-card/exam-question-card.component';
import { ExamTimerUrgencyState } from '../../../shared/components/exam-timer-badge/exam-timer-badge.component';
import {
  IPendingPlacementResult,
  buildPlacementResultReturnUrl,
  isValidMongoObjectId
} from '../../../core/utils/pending-placement.util';
import { IPlacementFinalResult } from './placement-result-report/placement-result-report.component';

export type PlacementGulfCountry = 'SA' | 'QA' | 'AE' | 'KW';
export type PlacementIntlDivision = 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM';

export type PlacementResultPayload = Partial<IPlacementFinalResult> & {
  totalQuestions: number;
  curriculum?: CurriculumCode | string;
  gradeLevel?: string;
  academicTerm?: AcademicTermCode | string;
};

export interface IPlacementGuestQueryState {
  readonly curriculum?: CurriculumCode;
  readonly gulfCountry?: PlacementGulfCountry;
  readonly intlDivision?: PlacementIntlDivision;
  readonly gradeLevel?: string;
  readonly term?: AcademicTermCode;
}

const VALID_GULF_COUNTRIES: PlacementGulfCountry[] = ['SA', 'QA', 'AE', 'KW'];
const VALID_INTL_DIVISIONS: PlacementIntlDivision[] = ['AMERICAN_CURRICULUM', 'BRITISH_CURRICULUM'];

export function resolvePlacementQuestionCardType(q: IPlacementQuestion | null): ExamQuestionCardType {
  if (!q) return 'MCQ';
  if (q.question_type === 'INPUT_TEXT') return 'INPUT_TEXT';
  if (q.question_type === 'ESSAY_PHOTO' || q.question_type === 'ESSAY' || !q.options || q.options.length === 0) {
    return 'ESSAY_PHOTO';
  }
  return 'MCQ';
}

export function mapPlacementQuestionOptions(q: IPlacementQuestion | null): IExamQuestionOption[] {
  return (q?.options ?? []).map((opt, idx) => ({ optionIndex: idx, text: opt.option_text }));
}

export function formatExamCountdown(sec: number): string {
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remainingSec = sec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(remainingSec)}` : `${pad(mins)}:${pad(remainingSec)}`;
}

export function resolveExamTimerUrgency(sec: number): ExamTimerUrgencyState {
  if (sec <= 0) return 'EXPIRED';
  if (sec <= 60) return 'CRITICAL';
  if (sec <= 120) return 'ORANGE_WARNING';
  if (sec <= 300) return 'WARNING';
  return 'CALM';
}

export function isPlacementQuestionAnswered(
  q: IPlacementQuestion,
  selectedAnswers: Record<string, number>,
  textAnswers: Record<string, string>,
  uploadedImages: Record<string, string[]>
): boolean {
  const qType = q.question_type || (q.options && q.options.length > 0 ? 'MCQ' : 'ESSAY_PHOTO');
  if (qType === 'INPUT_TEXT') return Boolean(textAnswers[q.question_id]?.trim());
  if (qType === 'ESSAY_PHOTO' || qType === 'ESSAY') {
    return (uploadedImages[q.question_id]?.length ?? 0) > 0 || Boolean(textAnswers[q.question_id]?.trim());
  }
  return selectedAnswers[q.question_id] !== undefined;
}

export function countAnsweredPlacementQuestions(
  questions: IPlacementQuestion[],
  selectedAnswers: Record<string, number>,
  textAnswers: Record<string, string>,
  uploadedImages: Record<string, string[]>
): number {
  if (questions.length > 0) {
    return questions.filter((q) =>
      isPlacementQuestionAnswered(q, selectedAnswers, textAnswers, uploadedImages)
    ).length;
  }
  const mcqKeys = Object.keys(selectedAnswers);
  const textKeys = Object.entries(textAnswers).filter(([, v]) => Boolean(v?.trim())).map(([k]) => k);
  const imgKeys = Object.entries(uploadedImages)
    .filter(([, v]) => Array.isArray(v) && v.length > 0)
    .map(([k]) => k);
  return new Set([...mcqKeys, ...textKeys, ...imgKeys]).size;
}

export function buildPlacementSubmitAnswers(
  mcqMap: Record<string, number>,
  textMap: Record<string, string>,
  imagesMap: Record<string, string[]>
): ISubmitPlacementPayload['answers'] {
  const questionIds = Array.from(
    new Set([
      ...Object.keys(mcqMap),
      ...Object.entries(textMap).filter(([, v]) => Boolean(v?.trim())).map(([k]) => k),
      ...Object.entries(imagesMap).filter(([, v]) => Array.isArray(v) && v.length > 0).map(([k]) => k)
    ])
  );

  return questionIds.map((questionId) => {
    const entry: ISubmitPlacementPayload['answers'][number] = { questionId };
    if (mcqMap[questionId] !== undefined) entry.selectedOption = mcqMap[questionId];
    const trimmedText = textMap[questionId]?.trim();
    if (trimmedText) entry.textAnswer = trimmedText;
    const imgs = imagesMap[questionId];
    if (imgs && imgs.length > 0) entry.uploadedImageUrls = imgs;
    return entry;
  });
}

export function parsePlacementGuestQueryParams(
  params: Record<string, any>,
  currentCurriculum: CurriculumCode
): IPlacementGuestQueryState {
  const curriculum = params['curriculum'] ? (params['curriculum'] as CurriculumCode) : undefined;
  const resolvedCurr = curriculum ?? currentCurriculum;
  const gulfCountry = VALID_GULF_COUNTRIES.includes(params['countryCode'])
    ? (params['countryCode'] as PlacementGulfCountry)
    : undefined;

  const rawGrade = params['gradeLevel'] || params['grade'] || undefined;

  let intlDivision: PlacementIntlDivision | undefined;
  if (VALID_INTL_DIVISIONS.includes(params['divisionCode'])) {
    intlDivision = params['divisionCode'] as PlacementIntlDivision;
  } else if (resolvedCurr === 'INTERNATIONAL' && rawGrade) {
    intlDivision = detectInternationalDivisionForGrade(rawGrade);
  }

  return {
    curriculum,
    gulfCountry,
    intlDivision,
    gradeLevel: rawGrade,
    term: params['term'] ? (params['term'] as AcademicTermCode) : undefined
  };
}

export function createEmptyPlacementTestFallback(
  curriculum: CurriculumCode,
  gradeLevel: string,
  term: AcademicTermCode
): IPlacementTestResponse {
  return {
    hasTest: false,
    assessment_id: '',
    title: 'امتحان تحديد المستوى',
    curriculum,
    grade_level: gradeLevel,
    academic_term: term,
    total_questions: 0,
    time_limit_minutes: 15,
    questions: []
  };
}

export function createPlacementSubmitFallback(totalQuestions: number): ISubmitPlacementResult {
  return {
    attemptId: 'att_' + Date.now(),
    score: 85,
    maxScore: 100,
    percentage: 85,
    passed: true,
    totalQuestions,
    correctAnswersCount: Math.ceil(totalQuestions * 0.85),
    isUnlocked: false
  };
}

export function buildPendingPlacementSnapshot(
  result: ISubmitPlacementResult,
  curriculum: CurriculumCode,
  gradeLevel: string,
  term: AcademicTermCode,
  gulfCountry: PlacementGulfCountry,
  intlDivision: PlacementIntlDivision
): Omit<IPendingPlacementResult, 'submittedAt'> {
  return {
    attemptId: result.attemptId,
    curriculum,
    gradeLevel,
    academicTerm: term,
    countryCode: curriculum === 'GULF' ? gulfCountry : undefined,
    divisionCode: curriculum === 'INTERNATIONAL' ? intlDivision : undefined,
    score: result.score,
    maxScore: result.maxScore,
    percentage: result.percentage,
    passed: result.passed,
    totalQuestions: result.totalQuestions,
    correctAnswersCount: result.correctAnswersCount,
    isLocked: !result.isUnlocked || result.status === 'LOCKED_BEHIND_GATE',
    unlockToken: result.unlockToken
  };
}

export function buildPlacementSubmitConfirmConfig(isArabic: boolean) {
  return {
    title: isArabic ? 'تأكيد التسليم' : 'Confirm Submission',
    message: isArabic ? 'إنهاء وتسليم إجاباتك؟' : 'Finish and submit your answers?',
    confirmLabel: isArabic ? 'تسليم' : 'Submit',
    cancelLabel: isArabic ? 'مراجعة' : 'Review',
    icon: 'check-circle' as const,
    isDestructive: false
  };
}

export function buildGuestPlacementLoginQueryParams(
  attemptId: string,
  curriculum: CurriculumCode,
  gradeLevel: string,
  term: AcademicTermCode,
  gulfCountry: PlacementGulfCountry,
  intlDivision: PlacementIntlDivision
): Record<string, string> {
  return {
    from: 'placement-test',
    attemptId,
    curriculum,
    gradeLevel,
    term,
    ...(curriculum === 'GULF' ? { countryCode: gulfCountry } : {}),
    ...(curriculum === 'INTERNATIONAL' ? { divisionCode: intlDivision } : {}),
    returnUrl: buildPlacementResultReturnUrl(attemptId)
  };
}

export interface IPlacementProgressSnapshot {
  readonly assessmentId?: string;
  readonly selectedAnswers: Record<string, number>;
  readonly textAnswers: Record<string, string>;
  readonly uploadedImages: Record<string, string[]>;
  readonly currentQuestionIdx: number;
  readonly endsAtMs: number;
}

const PLACEMENT_PROGRESS_PREFIX = 'sm_placement_progress_v1_';

function buildPlacementProgressKey(curriculum: string, gradeLevel: string, term: string): string {
  return `${PLACEMENT_PROGRESS_PREFIX}${curriculum}_${gradeLevel}_${term}`;
}

export function loadPlacementProgress(
  curriculum: string,
  gradeLevel: string,
  term: string
): IPlacementProgressSnapshot | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const key = buildPlacementProgressKey(curriculum, gradeLevel, term);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IPlacementProgressSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.endsAtMs === 'number' && parsed.endsAtMs > 0 && parsed.endsAtMs < Date.now() - 5 * 60_000) {
      window.localStorage.removeItem(key);
      return null;
    }
    return {
      assessmentId: typeof parsed.assessmentId === 'string' ? parsed.assessmentId : undefined,
      selectedAnswers: parsed.selectedAnswers && typeof parsed.selectedAnswers === 'object' ? parsed.selectedAnswers : {},
      textAnswers: parsed.textAnswers && typeof parsed.textAnswers === 'object' ? parsed.textAnswers : {},
      uploadedImages: parsed.uploadedImages && typeof parsed.uploadedImages === 'object' ? parsed.uploadedImages : {},
      currentQuestionIdx:
        typeof parsed.currentQuestionIdx === 'number' && parsed.currentQuestionIdx >= 0
          ? Math.floor(parsed.currentQuestionIdx)
          : 0,
      endsAtMs: typeof parsed.endsAtMs === 'number' ? parsed.endsAtMs : 0
    };
  } catch {
    return null;
  }
}

export function savePlacementProgress(
  curriculum: string,
  gradeLevel: string,
  term: string,
  snapshot: IPlacementProgressSnapshot
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(buildPlacementProgressKey(curriculum, gradeLevel, term), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearPlacementProgress(curriculum: string, gradeLevel: string, term: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(buildPlacementProgressKey(curriculum, gradeLevel, term));
  } catch {
    // Ignore storage errors
  }
}

export function resolveRestoredPlacementTimerSec(
  timeLimitMinutes: number,
  savedEndsAtMs?: number,
  hasSavedAnswers: boolean = false
): { remainingSec: number; endsAtMs: number } {
  const totalSec = timeLimitMinutes * 60;
  if (savedEndsAtMs && savedEndsAtMs > 0) {
    const remaining = Math.floor((savedEndsAtMs - Date.now()) / 1000);
    if (remaining > 0 && remaining <= totalSec) {
      return { remainingSec: remaining, endsAtMs: savedEndsAtMs };
    }
    if (remaining <= 0 && hasSavedAnswers) {
      return { remainingSec: 1, endsAtMs: Date.now() + 1000 };
    }
  }
  return { remainingSec: totalSec, endsAtMs: Date.now() + totalSec * 1000 };
}

export function mapPlacementResultSnapshot(res: PlacementResultPayload): IPlacementFinalResult {
  return {
    score: res.score ?? 0,
    maxScore: res.maxScore ?? 0,
    percentage: res.percentage ?? 0,
    passed: Boolean(res.passed),
    correctAnswersCount: res.correctAnswersCount ?? 0,
    totalQuestions: res.totalQuestions
  };
}

export function buildPlacementAttemptToolsKey(
  assessmentId: string | undefined,
  curriculum: string,
  gradeLevel: string,
  term: string
): string {
  return assessmentId
    ? `placement_${assessmentId}`
    : `placement_${curriculum}_${gradeLevel}_${term}`;
}

export function resolvePlacementRouteTrackSelection(
  params: Record<string, any>,
  currentCurriculum: CurriculumCode,
  isAuthenticatedUser: boolean,
  student?: { curriculum?: string | null; grade_level?: string | null; academic_term?: string | null } | null
): {
  curriculum?: CurriculumCode;
  gulfCountry?: PlacementGulfCountry;
  intlDivision?: PlacementIntlDivision;
  gradeLevel?: string;
  hasExplicitOrUserGrade: boolean;
  term?: AcademicTermCode;
} {
  const defaultCurriculum = (
    isAuthenticatedUser && student?.curriculum ? student.curriculum : currentCurriculum
  ) as CurriculumCode;
  const parsed = parsePlacementGuestQueryParams(params, defaultCurriculum);

  const curriculum =
    parsed.curriculum ?? (isAuthenticatedUser && student?.curriculum ? (student.curriculum as CurriculumCode) : undefined);

  let gradeLevel: string | undefined;
  let hasExplicitOrUserGrade = false;
  if (parsed.gradeLevel) {
    gradeLevel = parsed.gradeLevel;
    hasExplicitOrUserGrade = true;
  } else if (isAuthenticatedUser && student?.grade_level && !parsed.curriculum) {
    gradeLevel = student.grade_level;
    hasExplicitOrUserGrade = true;
  }

  const term =
    parsed.term ?? (isAuthenticatedUser && student?.academic_term ? (student.academic_term as AcademicTermCode) : undefined);

  return {
    curriculum,
    gulfCountry: parsed.gulfCountry,
    intlDivision: parsed.intlDivision,
    gradeLevel,
    hasExplicitOrUserGrade,
    term
  };
}

export function scrollWindowToTop(isBrowser: boolean, smooth: boolean = true): void {
  if (isBrowser && typeof window !== 'undefined') {
    window.scrollTo({ top: 0, left: 0, behavior: smooth ? 'smooth' : 'auto' });
  }
}

export function scrollToActiveQuestionElement(
  isBrowser: boolean,
  getElement: () => HTMLElement | undefined,
  smooth: boolean = true
): void {
  if (!isBrowser || typeof requestAnimationFrame === 'undefined') return;
  requestAnimationFrame(() => {
    const el = getElement();
    if (!el) {
      scrollWindowToTop(isBrowser, smooth);
      return;
    }
    const top = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: smooth ? 'smooth' : 'auto' });
  });
}

export interface IPlacementRestoreDeps {
  queryAttemptId: string | undefined;
  pending: IPendingPlacementResult | null;
  clearTimer: () => void;
  setLoading: (loading: boolean) => void;
  applyResult: (res: PlacementResultPayload, shouldScrollTop: boolean) => void;
  updateFinalResult: (snapshot: IPlacementFinalResult) => void;
  fallbackToExam: () => void;
  claimAttempt: (attemptId: string, unlockToken?: string) => Observable<ISubmitPlacementResult | null>;
  getMyAttempt: () => Observable<ISubmitPlacementResult | null>;
}

export function restoreAuthenticatedPlacementAttempt(deps: IPlacementRestoreDeps): void {
  deps.clearTimer();
  const { queryAttemptId, pending } = deps;

  if (pending && (!queryAttemptId || pending.attemptId === queryAttemptId)) {
    const needsServerScore = pending.isLocked || pending.score == null || pending.percentage == null;
    if (needsServerScore && isValidMongoObjectId(pending.attemptId)) {
      deps.setLoading(true);
      deps.claimAttempt(pending.attemptId, pending.unlockToken).subscribe((claimed) => {
        if (claimed) deps.applyResult(claimed, true);
        else deps.fallbackToExam();
      });
      return;
    }
    deps.applyResult(pending, true);
    if (isValidMongoObjectId(pending.attemptId)) {
      deps.claimAttempt(pending.attemptId, pending.unlockToken).subscribe((claimed) => {
        if (claimed?.score != null && claimed.percentage != null) {
          deps.updateFinalResult(mapPlacementResultSnapshot(claimed));
        }
      });
    }
    return;
  }

  const request$ = isValidMongoObjectId(queryAttemptId)
    ? deps.claimAttempt(queryAttemptId!, pending?.unlockToken)
    : deps.getMyAttempt();

  deps.setLoading(true);
  request$.subscribe((restored) => {
    if (restored) deps.applyResult(restored, true);
    else deps.fallbackToExam();
  });
}

export function resolveAvailablePlacementGrades(
  curriculum: CurriculumCode,
  selectedGulfCountry: PlacementGulfCountry,
  selectedIntlDivision: PlacementIntlDivision,
  selectedCode: string,
  getGrades: (curr: CurriculumCode, activeOnly: boolean, subFilter?: string) => readonly any[]
): readonly any[] {
  const subFilter =
    curriculum === 'GULF'
      ? selectedGulfCountry
      : curriculum === 'INTERNATIONAL'
        ? selectedIntlDivision
        : undefined;
  const activeGrades = getGrades(curriculum, true, subFilter);
  if (!selectedCode || activeGrades.some((g) => g.code === selectedCode)) {
    return activeGrades;
  }
  const allGrades = getGrades(curriculum, false, subFilter);
  const matchedSelected = allGrades.find((g) => g.code === selectedCode);
  return matchedSelected ? [...activeGrades, matchedSelected] : activeGrades;
}




