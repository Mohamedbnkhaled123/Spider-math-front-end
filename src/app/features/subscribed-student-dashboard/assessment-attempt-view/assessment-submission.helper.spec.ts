import { ActiveQuizRecord } from '../../../core/offline-db/quiz-cache.models';
import {
  buildAssessmentSubmissionPayload,
  mergeUploadedQuestionImages
} from './assessment-submission.helper';

describe('assessment-submission.helper', () => {
  const baseRecord: ActiveQuizRecord = {
    assessmentId: 'asm_1',
    title: 'Quiz 1',
    durationMinutes: 30,
    questions: [],
    elapsedSeconds: 0,
    selectedAnswers: { q1: 1 },
    textAnswers: { q2: '42' },
    uploadedImages: [],
    clientStartedAt: '2026-01-01T10:00:00.000Z',
    cachedAt: 1700000000000,
    lastSavedAt: 1700000000000,
    isCompleted: false
  };

  describe('mergeUploadedQuestionImages', () => {
    it('preserves real sizeKb and rotationDeg without fabricating 120', () => {
      const merged = mergeUploadedQuestionImages(
        [{ questionId: 'q_essay', imageUrl: 'https://cdn.example.com/1.webp', sizeKb: 38, rotationDeg: 90 }],
        'q_essay',
        [{ url: 'https://cdn.example.com/2.webp', sizeKb: 112, rotationDeg: 270 }],
        false
      );

      expect(merged.length).toBe(2);
      expect(merged[0]).toEqual({
        questionId: 'q_essay',
        imageUrl: 'https://cdn.example.com/1.webp',
        sizeKb: 38,
        rotationDeg: 90
      });
      expect(merged[1]).toEqual({
        questionId: 'q_essay',
        imageUrl: 'https://cdn.example.com/2.webp',
        sizeKb: 112,
        rotationDeg: 270
      });
    });

    it('omits sizeKb instead of fabricating 120 when missing or non-positive', () => {
      const merged = mergeUploadedQuestionImages(
        [{ questionId: 'q_essay', imageUrl: 'https://cdn.example.com/old.webp', rotationDeg: 0, sizeKb: 0 }],
        'q_essay',
        [{ url: 'https://cdn.example.com/new.webp', sizeKb: 0, rotationDeg: 180 }],
        false
      );

      expect(merged.length).toBe(2);
      expect('sizeKb' in merged[0]).toBeFalse();
      expect(merged[0].sizeKb).toBeUndefined();
      expect('sizeKb' in merged[1]).toBeFalse();
      expect(merged[1].sizeKb).toBeUndefined();
      expect(merged[1].rotationDeg).toBe(180);
    });

    it('ignores blank/whitespace uploaded URLs without wiping existing MCQ photo and rejects boolean sizeKb', () => {
      const existing = [{ questionId: 'q_mcq', imageUrl: 'https://cdn.example.com/keep.webp', sizeKb: 33, rotationDeg: 90 }];
      const mcqMerged = mergeUploadedQuestionImages(
        existing,
        'q_mcq',
        [{ url: '   ', sizeKb: true as unknown as number, rotationDeg: 180 }],
        true
      );
      expect(mcqMerged).toEqual(existing);

      const boolSizeMerged = mergeUploadedQuestionImages(
        [],
        'q_mcq',
        [{ url: 'https://cdn.example.com/new.webp', sizeKb: true as unknown as number, rotationDeg: 0 }],
        true
      );
      expect(boolSizeMerged.length).toBe(1);
      expect('sizeKb' in boolSizeMerged[0]).toBeFalse();
    });

    it('keeps only the latest photo for MCQ and deduplicates essay pages up to 2', () => {
      const mcqMerged = mergeUploadedQuestionImages(
        [{ questionId: 'q_mcq', imageUrl: 'https://cdn.example.com/a.webp', sizeKb: 10, rotationDeg: 0 }],
        'q_mcq',
        [{ url: 'https://cdn.example.com/b.webp', sizeKb: 25, rotationDeg: 90 }],
        true
      );
      expect(mcqMerged.length).toBe(1);
      expect(mcqMerged[0].imageUrl).toBe('https://cdn.example.com/b.webp');
      expect(mcqMerged[0].sizeKb).toBe(25);

      const essayMerged = mergeUploadedQuestionImages(
        [
          { questionId: 'q_e', imageUrl: 'https://cdn.example.com/1.webp', sizeKb: 15, rotationDeg: 0 },
          { questionId: 'q_e', imageUrl: 'https://cdn.example.com/2.webp', sizeKb: 20, rotationDeg: 0 }
        ],
        'q_e',
        [{ url: 'https://cdn.example.com/2.webp', sizeKb: 22, rotationDeg: 90 }],
        false
      );
      expect(essayMerged.length).toBe(2);
      expect(essayMerged[1].sizeKb).toBe(22);
      expect(essayMerged[1].rotationDeg).toBe(90);
    });
  });

  describe('buildAssessmentSubmissionPayload', () => {
    it('preserves elapsed_time_sec === 0 without substituting 120s', () => {
      const built = buildAssessmentSubmissionPayload(baseRecord, 'idem_key_123456', false);
      expect(built.totalElapsedSec).toBe(0);
      expect(built.payload.elapsed_time_sec).toBe(0);

      const builtFromNull = buildAssessmentSubmissionPayload(null, 'idem_key_654321', true);
      expect(builtFromNull.totalElapsedSec).toBe(0);
      expect(builtFromNull.payload.elapsed_time_sec).toBe(0);
    });

    it('clamps negative elapsed seconds to 0 and sums multi-module elapsed seconds', () => {
      const negativeBuilt = buildAssessmentSubmissionPayload(
        { ...baseRecord, elapsedSeconds: -15, module1ElapsedSeconds: 0 },
        'idem_key_neg',
        false
      );
      expect(negativeBuilt.totalElapsedSec).toBe(0);
      expect(negativeBuilt.payload.elapsed_time_sec).toBe(0);

      const multiBuilt = buildAssessmentSubmissionPayload(
        { ...baseRecord, module1ElapsedSeconds: 600, elapsedSeconds: 45 },
        'idem_key_multi',
        false
      );
      expect(multiBuilt.totalElapsedSec).toBe(645);
      expect(multiBuilt.payload.elapsed_time_sec).toBe(645);

      const corruptModuleBuilt = buildAssessmentSubmissionPayload(
        { ...baseRecord, module1ElapsedSeconds: -10, elapsedSeconds: 45 },
        'idem_key_corrupt_mod',
        false
      );
      expect(corruptModuleBuilt.totalElapsedSec).toBe(45);

      const infiniteModuleBuilt = buildAssessmentSubmissionPayload(
        { ...baseRecord, module1ElapsedSeconds: Number.POSITIVE_INFINITY, elapsedSeconds: 45 },
        'idem_key_inf_mod',
        false
      );
      expect(infiniteModuleBuilt.totalElapsedSec).toBe(45);
    });

    it('forwards exact size_kb and omits size_kb when missing or non-positive instead of sending 120', () => {
      const built = buildAssessmentSubmissionPayload(
        {
          ...baseRecord,
          elapsedSeconds: 5,
          uploadedImages: [
            { questionId: 'q_a', imageUrl: 'https://cdn.example.com/a.webp', sizeKb: 47, rotationDeg: 90 },
            { questionId: 'q_b', imageUrl: 'https://cdn.example.com/b.webp', rotationDeg: 180 },
            { questionId: 'q_c', imageUrl: 'https://cdn.example.com/c.webp', sizeKb: 0, rotationDeg: 0 }
          ]
        },
        'idem_key_imgs',
        false
      );

      expect(built.homeworkImgs[0]).toEqual({
        question_id: 'q_a',
        image_url: 'https://cdn.example.com/a.webp',
        size_kb: 47,
        rotation_deg: 90
      });
      expect('size_kb' in built.homeworkImgs[1]).toBeFalse();
      expect(built.homeworkImgs[1].rotation_deg).toBe(180);
      expect('size_kb' in built.homeworkImgs[2]).toBeFalse();
      expect(built.payload.uploaded_solution_imgs).toEqual(built.homeworkImgs);
    });
  });
});
