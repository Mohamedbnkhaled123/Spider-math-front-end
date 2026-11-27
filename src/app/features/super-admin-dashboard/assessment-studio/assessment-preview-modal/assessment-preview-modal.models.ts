/**
 * Spider Math Educational Platform (v2.2)
 * Phase 15 - Milestone 3: Teacher Student-Simulation Preview Models
 */

import { IAdminAssessmentQuestion } from '@core/models';
import {
  isTextAnswerMatch,
  normalizeDigits,
  normalizeTextAnswer,
  parseMathNumericValue
} from '../../shared/admin-math-answer.util';

export {
  isTextAnswerMatch,
  normalizeDigits,
  normalizeTextAnswer,
  parseMathNumericValue
};

export interface PreviewScoringSummary {
  allQuestionsCount: number;
  mcqCount: number;
  inputTextCount: number;
  essayCount: number;
  hasEssayQuestions: boolean;
  totalPoints: number;
  autoTotalPoints: number;
  autoEarnedPoints: number;
  mcqTotalPoints: number;
  mcqEarnedPoints: number;
  inputTextTotalPoints: number;
  inputTextEarnedPoints: number;
  essayTotalPoints: number;
  percentage: number;
  isPassed: boolean;
}

export function isInputTextQuestion(q: IAdminAssessmentQuestion): boolean {
  if (!q) return false;
  const rawType = ((q.type as string) || '').toUpperCase();
  if (rawType === 'INPUT_TEXT' || rawType === 'SHORT_ANSWER') return true;
  if (
    rawType !== 'ESSAY' &&
    rawType !== 'ESSAY_PHOTO' &&
    Array.isArray(q.acceptedAnswers) &&
    q.acceptedAnswers.length > 0
  ) {
    return true;
  }
  return false;
}

export function isEssayQuestion(q: IAdminAssessmentQuestion): boolean {
  if (!q) return false;
  if (isInputTextQuestion(q)) return false;
  const rawType = ((q.type as string) || '').toUpperCase();
  if (rawType === 'ESSAY' || rawType === 'ESSAY_PHOTO') return true;
  if (rawType === 'MCQ') return false;
  return !q.options || q.options.length === 0;
}

export function isMcqQuestion(q: IAdminAssessmentQuestion): boolean {
  if (!q) return false;
  return !isInputTextQuestion(q) && !isEssayQuestion(q);
}

export function getAcceptedAnswersForQuestion(q: IAdminAssessmentQuestion): string[] {
  if (!q) return [];
  const list: string[] = [];
  const rawAccepted = q.acceptedAnswers || (q as any).accepted_answers;
  if (Array.isArray(rawAccepted)) {
    for (const item of rawAccepted) {
      if (typeof item === 'string' && item.trim()) {
        const trimmed = item.trim();
        if (!list.includes(trimmed)) list.push(trimmed);
      }
    }
  }
  const modelAns = q.explanationAr || (q as any).model_answer_text;
  if (modelAns && typeof modelAns === 'string' && modelAns.trim()) {
    const trimmed = modelAns.trim();
    if (!list.includes(trimmed)) list.push(trimmed);
  }
  return list;
}
