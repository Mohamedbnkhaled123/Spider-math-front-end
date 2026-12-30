import { IAdminAssessmentQuestion } from '@core/models';
import {
  AnswerKeyModuleFilter,
  IAnswerKeyMatchQuestionInput
} from './assessment-answer-key-modal.models';

export const DEFAULT_ANSWER_KEY_MATCH_BATCH_SIZE = 11;

export interface IAnswerKeyPreparedQuestion {
  readonly question: IAdminAssessmentQuestion;
  readonly order: number;
  readonly moduleIndex?: 1 | 2;
  readonly moduleQuestionNumber?: number;
  readonly payload: IAnswerKeyMatchQuestionInput;
}

export interface IAnswerKeyMatchBatch {
  readonly batchIndex: number;
  readonly totalBatches: number;
  readonly moduleIndex?: 1 | 2;
  readonly items: readonly IAnswerKeyPreparedQuestion[];
}

export function hasMultiModuleQuestions(
  questions: readonly IAdminAssessmentQuestion[]
): boolean {
  return questions.some((q) => q.moduleIndex === 2);
}

/**
 * Prepares questions with accurate global `order` AND per-module restarted numbering
 * (`moduleIndex`: 1|2, `moduleQuestionNumber`: 1..22 for Digital SAT exams), then splits
 * them into module-pure batches of at most `maxBatchSize` so large 44-question PDFs
 * never hit serverless timeouts or output token caps.
 */
export function buildAnswerKeyMatchBatches(
  questions: readonly IAdminAssessmentQuestion[],
  moduleFilter: AnswerKeyModuleFilter = 'ALL',
  maxBatchSize = DEFAULT_ANSWER_KEY_MATCH_BATCH_SIZE
): {
  readonly isMultiModule: boolean;
  readonly targetQuestions: readonly IAnswerKeyPreparedQuestion[];
  readonly batches: readonly IAnswerKeyMatchBatch[];
} {
  const isMultiModule = hasMultiModuleQuestions(questions);
  const safeBatchSize = Math.max(1, Math.floor(maxBatchSize));

  let mod1Counter = 0;
  let mod2Counter = 0;

  const preparedAll: IAnswerKeyPreparedQuestion[] = questions.map((q, idx) => {
    const order = q.order || idx + 1;
    let moduleIndex: 1 | 2 | undefined;
    let moduleQuestionNumber: number | undefined;

    if (isMultiModule) {
      moduleIndex = q.moduleIndex === 2 ? 2 : 1;
      moduleQuestionNumber = moduleIndex === 2 ? ++mod2Counter : ++mod1Counter;
    }

    const payload: IAnswerKeyMatchQuestionInput = {
      questionId: q.id,
      order,
      ...(moduleIndex !== undefined ? { moduleIndex } : {}),
      ...(moduleQuestionNumber !== undefined ? { moduleQuestionNumber } : {}),
      questionType: q.type,
      questionText: q.textAr || '',
      options: q.type === 'MCQ' ? (q.options || []) : []
    };

    return {
      question: q,
      order,
      ...(moduleIndex !== undefined ? { moduleIndex } : {}),
      ...(moduleQuestionNumber !== undefined ? { moduleQuestionNumber } : {}),
      payload
    };
  });

  const targetQuestions =
    isMultiModule && moduleFilter !== 'ALL'
      ? preparedAll.filter((item) => item.moduleIndex === moduleFilter)
      : preparedAll;

  // Group into module-pure buckets first so a single AI request never mixes Module 1 & Module 2
  const rawChunks: Array<{ moduleIndex?: 1 | 2; items: IAnswerKeyPreparedQuestion[] }> = [];

  if (isMultiModule) {
    const modGroups: Array<1 | 2> = moduleFilter === 'ALL' ? [1, 2] : [moduleFilter];
    for (const mod of modGroups) {
      const modItems = targetQuestions.filter((item) => item.moduleIndex === mod);
      for (let i = 0; i < modItems.length; i += safeBatchSize) {
        rawChunks.push({
          moduleIndex: mod,
          items: modItems.slice(i, i + safeBatchSize)
        });
      }
    }
  } else {
    for (let i = 0; i < targetQuestions.length; i += safeBatchSize) {
      rawChunks.push({
        items: targetQuestions.slice(i, i + safeBatchSize)
      });
    }
  }

  const totalBatches = rawChunks.length;
  const batches: IAnswerKeyMatchBatch[] = rawChunks.map((chunk, idx) => ({
    batchIndex: idx + 1,
    totalBatches,
    ...(chunk.moduleIndex !== undefined ? { moduleIndex: chunk.moduleIndex } : {}),
    items: chunk.items
  }));

  return {
    isMultiModule,
    targetQuestions,
    batches
  };
}
