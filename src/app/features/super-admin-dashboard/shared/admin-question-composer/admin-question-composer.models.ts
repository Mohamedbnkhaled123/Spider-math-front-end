export type AdminQuestionDraftType = 'MCQ' | 'ESSAY' | 'INPUT_TEXT';
export type AdminSolutionLinkType = 'VIDEO' | 'POST';

export interface AdminQuestionComposerDraft {
  type: AdminQuestionDraftType;
  textAr: string;
  imageUrl: string | null;
  options: string[];
  optionImageUrls?: (string | null)[];
  correctIndex: number;
  acceptedAnswers: string[];
  youtubeUrl: string;
  solutionType: AdminSolutionLinkType;
  modelAnswerText?: string;
  topicId?: string | null;
  topicKey?: string | null;
  points: number;
  moduleIndex: 1 | 2;
}
