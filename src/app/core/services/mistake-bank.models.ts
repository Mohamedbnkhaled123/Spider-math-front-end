export type MistakeStatus = 'ACTIVE' | 'MASTERED';
export type MistakeFilterStatus = 'ACTIVE' | 'MASTERED' | 'ALL';
export type MistakeQuestionType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY_PHOTO';

export interface IMistakeBankSummary {
  readonly totalCount: number;
  readonly activeCount: number;
  readonly masteredCount: number;
  readonly practicedCount: number;
  readonly totalRetakeAttempts: number;
  readonly attempt1AccuracyPct: number;
  readonly retakeMasteryPct: number;
  readonly retakeImprovementPct: number;
}

export interface IMistakeAssessmentGroup {
  readonly assessmentId: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly assessmentType: string;
  readonly unitPackageId: string | null;
  readonly activeCount: number;
  readonly masteredCount: number;
  readonly totalCount: number;
}

export interface IMistakeTopicGroup {
  readonly topicKey: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly activeCount: number;
  readonly masteredCount: number;
  readonly totalCount: number;
}

export interface IMistakeBankItem {
  readonly mistakeId: string;
  readonly assessmentId: string;
  readonly assessmentTitleAr: string;
  readonly assessmentTitleEn: string;
  readonly assessmentType: string;
  readonly unitPackageId: string | null;
  readonly questionId: string;
  readonly questionType: MistakeQuestionType;
  readonly questionText: string;
  readonly questionImageUrl: string | null;
  readonly options: string[];
  readonly optionImageUrls?: (string | null)[];
  readonly points: number;
  readonly topicKey: string;
  readonly topicNameAr: string;
  readonly topicNameEn: string;
  readonly status: MistakeStatus;
  readonly firstWrongAt: string;
  readonly firstWrongAnswer: unknown;
  readonly attemptsCount: number;
  readonly masteredAt: string | null;
  readonly lastAttemptCorrect: boolean | null;
  readonly teacherNote?: string | null;
}

export interface IMistakeBankResponse {
  readonly summary: IMistakeBankSummary;
  readonly byAssessment: IMistakeAssessmentGroup[];
  readonly byTopic: IMistakeTopicGroup[];
  readonly items: IMistakeBankItem[];
}

export interface IMistakePracticeQuestion {
  readonly mistakeId: string;
  readonly assessmentId: string;
  readonly assessmentTitleAr: string;
  readonly assessmentTitleEn: string;
  readonly questionId: string;
  readonly questionType: MistakeQuestionType;
  readonly questionText: string;
  readonly questionImageUrl: string | null;
  readonly options: string[];
  readonly optionImageUrls?: (string | null)[];
  readonly points: number;
  readonly topicKey: string;
  readonly topicNameAr: string;
  readonly topicNameEn: string;
  readonly status: MistakeStatus;
  readonly attemptsCount: number;
  readonly graphCalculator: 'NONE' | 'DESMOS';
}

export interface IMistakePracticeSessionResponse {
  readonly sessionId: string;
  readonly totalQuestions: number;
  readonly questions: IMistakePracticeQuestion[];
}

export interface IRetakeAnswerSubmission {
  readonly mistake_id?: string;
  readonly assessment_id: string;
  readonly question_id: string;
  readonly selected_option_index?: number | null;
  readonly text_answer?: string | null;
  readonly self_marked_correct?: boolean;
}

export interface IMistakeRetakeResultItem {
  readonly mistakeId: string;
  readonly assessmentId: string;
  readonly assessmentTitleAr: string;
  readonly assessmentTitleEn: string;
  readonly questionId: string;
  readonly questionType: MistakeQuestionType;
  readonly questionText: string;
  readonly questionImageUrl: string | null;
  readonly options: string[];
  readonly optionImageUrls?: (string | null)[];
  readonly points: number;
  readonly topicKey: string;
  readonly topicNameAr: string;
  readonly topicNameEn: string;
  readonly selectedOptionIndex: number | null;
  readonly textAnswer: string | null;
  readonly correctOptionIndex: number | null;
  readonly acceptedAnswers: string[];
  readonly modelAnswerText: string;
  readonly model_answer_text: string;
  readonly teacherNote?: string | null;
  readonly youtubeSolutionUrl: string | null;
  readonly isCorrect: boolean;
  readonly newlyMastered: boolean;
  readonly status: MistakeStatus;
  readonly attemptsCount: number;
}

export interface IMistakeRetakeSummary {
  readonly totalAnswered: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly newlyMasteredCount: number;
  readonly accuracyPercentage: number;
  readonly attempt1AccuracyPct: number;
  readonly retakeImprovementPct: number;
}

export interface IMistakeRetakeSubmitResponse {
  readonly summary: IMistakeRetakeSummary;
  readonly results: IMistakeRetakeResultItem[];
}
