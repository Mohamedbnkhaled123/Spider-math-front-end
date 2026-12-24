/**
 * Spider Math Educational Platform (v2.2)
 * Phase 15: Teacher Assessment Auto-Save & Draft Models (Milestone 2 - R2)
 */

import {
  AcademicTermCode,
  CalculatorType,
  CurriculumCode,
  IAdminAssessmentQuestion,
  IBaseAssessmentTiming,
  ModuleIndex,
  QuestionType
} from '@core/models';

export type DraftType = 'NEW' | 'EDIT';
export type DraftSolutionLinkType = 'VIDEO' | 'POST';

export interface QuestionComposerOriginalSnapshot {
  type: 'MCQ' | 'INPUT_TEXT' | 'ESSAY';
  textAr: string;
  imageUrl: string | null;
  options: string[];
  correctIndex: number;
  acceptedAnswers: string[];
  youtubeUrl: string;
  solutionType: DraftSolutionLinkType;
  modelAnswerText?: string;
  topicId?: string | null;
  topicKey?: string | null;
  points: number;
  moduleIndex: 1 | 2;
}

export interface QuestionComposerSnapshot {
  editingQuestionId: string | null;
  type: QuestionType;
  textAr: string;
  imageUrl: string | null;
  options: string[];
  acceptedAnswers?: string[];
  correctIndex: number;
  points: number;
  moduleIndex?: ModuleIndex;
  youtubeUrl: string;
  solutionType?: DraftSolutionLinkType;
  modelAnswerText?: string;
  topicId?: string | null;
  topicKey?: string | null;
  originalSnapshot?: QuestionComposerOriginalSnapshot | null;
}

export interface AssessmentDraft extends IBaseAssessmentTiming {
  draftId: string;              // Primary key (assessmentId for existing, or 'new_assessment_draft')
  assessmentId?: string | null; // Nullable if creating a new assessment
  draftType?: DraftType;        // 'NEW' | 'EDIT'
  titleAr: string;
  titleEn?: string;
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode | null;
  calculatorType: CalculatorType;
  passPercentage: number;
  maxAttempts: number;
  isScheduled: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
  isPlacementTest: boolean;
  isFree?: boolean;
  requiresTeacherReview: boolean;
  requiresPassToUnlockNext?: boolean;
  delayedAnswerReveal?: boolean;
  answersRevealedManually?: boolean;
  hideYoutubeSolutionInput?: boolean;
  hideQuestionImageInput?: boolean;
  totalPoints: number;
  questions: IAdminAssessmentQuestion[];
  composerSnapshot?: QuestionComposerSnapshot;
  createdAt: number;
  updatedAt: number;
  unitId?: string;
  lectureId?: string | null;
  assessmentType?: string;
  studioContext?: 'CURRICULUM_STUDIO' | 'ASSESSMENT_STUDIO';
}

export type AssessmentDraftRecord = AssessmentDraft;
