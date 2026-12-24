import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AcademicTermCode, CurriculumCode } from '@core/models';
import {
  CurriculumTrackTermMeta,
  curriculumHasTerms
} from '../../../../core/constants/curriculum-tree.constant';
import {
  AllQuizSubmissionItem,
  QuestionAnswerDetail,
  QuizSubmissionStats
} from '../interactive-grading-studio.models';
import { isTextAnswerMatch } from '../../shared/admin-math-answer.util';
import { AdminGulfCountryCode, AdminIntlDivisionCode } from '../../shared/admin-curriculum-catalog.service';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';

export interface SubmissionsMemoryCacheEntry {
  submissions: AllQuizSubmissionItem[];
  stats: QuizSubmissionStats;
  timestamp: number;
}

export interface SubmissionsQueryOptions {
  useActiveCategoryParams: boolean;
  hasActiveCategoryFilter: boolean;
  selectedCurriculum: 'ALL' | CurriculumCode;
  selectedGulfCountry: 'ALL' | AdminGulfCountryCode;
  selectedIntlDivision: 'ALL' | AdminIntlDivisionCode;
  selectedGrade: string;
  currentCurriculumHasTerms: boolean;
  selectedTerm: 'ALL' | AcademicTermCode;
  includeHidden: boolean;
}

const MEMORY_CACHE_TTL_MS = 60_000;
const SUBMISSIONS_CACHE_KEY = 'admin_grading_submissions';

/**
 * Pure mapper converting raw backend submission records into strongly typed
 * `AllQuizSubmissionItem` rows while preserving per-question essay image isolation
 * and exact fractional manual grades (e.g., 0.5 half-point awards).
 */
export function mapRawSubmissions(
  rawList: any[],
  tracks?: readonly CurriculumTrackTermMeta[]
): AllQuizSubmissionItem[] {
  return (rawList || []).map((s: any) => {
    const student = s.student_id || {};
    const assessment = s.assessment_id || {};
    const questionsList: any[] = assessment.questions || [];
    const calculatedPoints =
      questionsList.length > 0
        ? questionsList.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
        : 10;
    const totalPoints =
      assessment.total_points && assessment.total_points > 0
        ? assessment.total_points
        : calculatedPoints;

    let status: 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS' = 'PUBLISHED';
    if (s.sync_queue_status === 'IN_PROGRESS') {
      status = 'IN_PROGRESS';
    } else if (s.result_visibility === 'HIDDEN_PENDING_TEACHER') {
      status = 'PENDING';
    }

    const mcqLookup = new Map<string, any>(
      (s.mcq_answers || []).map((a: any) => [a.question_id?.toString() || a.question_id, a])
    );
    const textLookup = new Map<string, any>(
      (s.text_answers || []).map((a: any) => [a.question_id?.toString() || a.question_id, a])
    );
    const essayLookup = new Map<string, any>(
      (s.essay_answers || []).map((a: any) => [a.question_id?.toString() || a.question_id, a])
    );
    const customMistakeLookup = new Map<string, { errorNote: string; youtubeSolutionUrl: string | null }>();
    const unlinkedCustomMistakes: Array<{ errorNote: string; youtubeSolutionUrl?: string | null }> = [];
    for (const c of s.custom_mistake_cases || []) {
      const note = typeof c?.error_note === 'string' ? c.error_note.trim() : '';
      const ytUrl = typeof c?.youtube_solution_url === 'string' && c.youtube_solution_url.trim()
        ? c.youtube_solution_url.trim()
        : null;
      const qKey = c?.question_id?.toString?.() || (typeof c?.question_id === 'string' ? c.question_id : '');
      if (qKey) {
        if (!customMistakeLookup.has(qKey)) {
          customMistakeLookup.set(qKey, { errorNote: note, youtubeSolutionUrl: ytUrl });
        }
      } else if (note || ytUrl) {
        unlinkedCustomMistakes.push({ errorNote: note, youtubeSolutionUrl: ytUrl });
      }
    }
    const imagesList: Array<{ question_id?: string; image_url: string; rotation_deg?: number }> =
      s.uploaded_solution_imgs || [];

    const totalEssayCount = questionsList.filter((x: any) => {
      const rt = (x.question_type || x.type || x.questionType || '').toUpperCase();
      const hasOpts = Array.isArray(x.options) && x.options.length > 0;
      const hasAcc =
        (Array.isArray(x.accepted_answers) && x.accepted_answers.length > 0) ||
        (Array.isArray(x.acceptedAnswers) && x.acceptedAnswers.length > 0);
      return (
        rt === 'ESSAY_PHOTO' ||
        rt === 'ESSAY' ||
        (!hasOpts && !hasAcc && rt !== 'INPUT_TEXT' && rt !== 'SHORT_ANSWER')
      );
    }).length;
    const hasAnyTaggedImage = imagesList.some((img) => Boolean(img.question_id));

    const mappedAnswers: QuestionAnswerDetail[] = questionsList.map((q: any, idx: number) => {
      const qId = q._id?.toString() || q._id || `q_${idx}`;
      const rawType = (q.question_type || q.type || q.questionType || '').toUpperCase();
      const hasAccepted =
        (Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0) ||
        (Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0);
      const hasOptions = Array.isArray(q.options) && q.options.length > 0;

      let qType: 'MCQ' | 'INPUT_TEXT' | 'ESSAY_PHOTO';
      if (rawType === 'INPUT_TEXT' || rawType === 'SHORT_ANSWER' || hasAccepted) {
        qType = 'INPUT_TEXT';
      } else if (rawType === 'ESSAY_PHOTO' || rawType === 'ESSAY' || (!hasOptions && !hasAccepted)) {
        qType = 'ESSAY_PHOTO';
      } else {
        qType = 'MCQ';
      }
      const points = Number(q.points) || 1;
      const modelAns = (
        q.model_answer_text ||
        q.modelAnswerText ||
        q.explanationAr ||
        q.explanation_ar ||
        ''
      ).trim();

      if (qType === 'MCQ') {
        const ans = mcqLookup.get(qId);
        const customMeta = customMistakeLookup.get(qId);
        const isCorrect = ans ? !!ans.is_correct : false;
        const pointsEarned = ans ? ans.points_earned ?? (isCorrect ? points : 0) : 0;
        return {
          questionId: qId,
          questionText: q.question_text || q.textAr || `السؤال ${idx + 1}`,
          questionType: 'MCQ',
          points,
          pointsEarned,
          isCorrect,
          selectedOptionIndex: ans?.selected_option_index,
          correctOptionIndex: q.correct_option_index,
          options: Array.isArray(q.options)
            ? q.options.map((opt: any) => (typeof opt === 'string' ? opt : opt.text_ar || opt.text || ''))
            : [],
          ...(Array.isArray(q.option_image_urls || q.optionImageUrls) &&
          (q.option_image_urls || q.optionImageUrls).some(Boolean)
            ? {
                optionImageUrls: (q.option_image_urls || q.optionImageUrls).map((u: unknown) =>
                  typeof u === 'string' && u.trim() ? u.trim() : null
                )
              }
            : {}),
          modelAnswerText: modelAns,
          imageUrl: q.question_image_url || q.questionImageUrl || null,
          uploadedImageUrl: null,
          teacherNote: customMeta?.errorNote || '',
          youtubeSolutionUrl: customMeta?.youtubeSolutionUrl || q.youtube_solution_url || null
        };
      }

      if (qType === 'INPUT_TEXT') {
        const ans = textLookup.get(qId) || (s.text_answers && s.text_answers[idx]);
        const customMeta = customMistakeLookup.get(qId);
        const studentText = ans?.text_answer || (typeof ans === 'string' ? ans : '');
        const accepted = Array.isArray(q.accepted_answers)
          ? q.accepted_answers
          : Array.isArray(q.acceptedAnswers)
            ? q.acceptedAnswers
            : [];
        const candidates = [...accepted];
        if (modelAns && !candidates.includes(modelAns)) {
          candidates.push(modelAns);
        }

        let isCorrect = ans ? !!ans.is_correct : false;
        if (!isCorrect && studentText && candidates.length > 0) {
          isCorrect = candidates.some((c) => isTextAnswerMatch(studentText, c));
        }

        const pointsEarned = isCorrect ? ans?.points_earned || points : 0;
        return {
          questionId: qId,
          questionText: q.question_text || q.textAr || `السؤال ${idx + 1}`,
          questionType: 'INPUT_TEXT',
          points,
          pointsEarned,
          isCorrect,
          studentTextAnswer: studentText,
          acceptedAnswers: accepted,
          modelAnswerText: modelAns,
          imageUrl: q.question_image_url || q.questionImageUrl || null,
          uploadedImageUrl: null,
          teacherNote: customMeta?.errorNote || '',
          youtubeSolutionUrl: customMeta?.youtubeSolutionUrl || q.youtube_solution_url || null
        };
      }

      // ESSAY_PHOTO: strict per-question image isolation (never leak Question 8's image to Question 9)
      const matchingImages = imagesList
        .filter((img) => {
          if (img.question_id) {
            return img.question_id.toString() === qId;
          }
          return !hasAnyTaggedImage && totalEssayCount === 1;
        })
        .map((img) => ({
          questionId: img.question_id ? img.question_id.toString() : qId,
          imageUrl: img.image_url,
          rotationDeg: Number(img.rotation_deg ?? (img as any).rotationDeg ?? 0) || 0
        }));

      const essayAns = essayLookup.get(qId);
      let isPendingManualGrading = status !== 'IN_PROGRESS';
      let gradingDecision: 'FULL' | 'HALF' | 'ZERO' | null = null;
      let pointsEarned = 0;

      const totalEssay = questionsList.filter((x: any) => (x.question_type || 'MCQ') === 'ESSAY_PHOTO').length;

      const hasExplicitEssayGrade =
        !!essayAns &&
        (Boolean(essayAns.decision) ||
          Boolean(essayAns.graded_at) ||
          Number(essayAns.points_earned) > 0 ||
          status === 'PUBLISHED');

      if (status !== 'IN_PROGRESS' && hasExplicitEssayGrade) {
        isPendingManualGrading = false;
        pointsEarned = Number(essayAns.points_earned) || 0;
        gradingDecision =
          essayAns.decision || (pointsEarned >= points ? 'FULL' : pointsEarned > 0 ? 'HALF' : 'ZERO');
      } else if (
        status !== 'IN_PROGRESS' &&
        s.essay_manual_score !== undefined &&
        s.essay_manual_score !== null &&
        Number(s.essay_manual_score) > 0
      ) {
        isPendingManualGrading = false;
        if (totalEssay === 1) {
          pointsEarned = Number(s.essay_manual_score) || 0;
        } else if (totalEssay > 1) {
          pointsEarned = Math.round((Number(s.essay_manual_score) / totalEssay) * 10) / 10;
        }
        gradingDecision = pointsEarned >= points ? 'FULL' : pointsEarned > 0 ? 'HALF' : 'ZERO';
      }

      const customMeta = customMistakeLookup.get(qId);
      const essayNote = typeof essayAns?.teacher_note === 'string' ? essayAns.teacher_note.trim() : '';

      return {
        questionId: qId,
        questionText: q.question_text || `السؤال ${idx + 1}`,
        questionType: 'ESSAY_PHOTO',
        points,
        pointsEarned,
        isCorrect: pointsEarned > 0,
        isPendingManualGrading,
        gradingDecision,
        studentSolutionImages: matchingImages,
        modelAnswerText: modelAns,
        imageUrl: q.question_image_url || null,
        uploadedImageUrl: matchingImages[0]?.imageUrl || null,
        teacherNote: customMeta?.errorNote || essayNote || '',
        youtubeSolutionUrl: customMeta?.youtubeSolutionUrl || q.youtube_solution_url || null
      };
    });

    const autoScore = mappedAnswers
      .filter((a) => a.questionType !== 'ESSAY_PHOTO')
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);

    const hasGradedEssayAnswer = mappedAnswers.some(
      (a) => a.questionType === 'ESSAY_PHOTO' && !a.isPendingManualGrading
    );
    const manualEssayFromAnswers = mappedAnswers
      .filter((a) => a.questionType === 'ESSAY_PHOTO')
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);

    const effectiveEssayScore = hasGradedEssayAnswer
      ? Math.round(manualEssayFromAnswers * 100) / 100
      : Math.round((Number(s.essay_manual_score) || 0) * 100) / 100;
    const computedFinalScore = Math.round((autoScore + effectiveEssayScore) * 100) / 100;
    const isFinalScoreOverridden = Boolean(s.is_final_score_overridden);
    const finalScore =
      status === 'PUBLISHED' &&
      isFinalScoreOverridden &&
      s.final_total_score !== undefined &&
      s.final_total_score !== null &&
      Number.isFinite(Number(s.final_total_score))
        ? Math.round(Number(s.final_total_score) * 100) / 100
        : computedFinalScore;
    const scorePercentage = totalPoints > 0 ? Math.round((finalScore / totalPoints) * 100) : 0;

    const resolvedCurriculum = assessment.curriculum || student.curriculum || 'EGYPTIAN';
    const resolvedGradeLevel = assessment.grade_level || student.grade_level || '';
    const hasTerms = curriculumHasTerms(resolvedCurriculum, resolvedGradeLevel, tracks);

    return {
      id: s._id,
      studentId: student._id || student.id || '',
      studentName: student.full_name || 'طالب سبايدر ماث',
      haCode: student.student_code || 'HA1001',
      parentPhone: student.parent_phone || student.phone_number || student.phone,
      curriculum: resolvedCurriculum,
      gradeLevel: resolvedGradeLevel,
      academicTerm: hasTerms ? assessment.academic_term || student.academic_term || '' : '',
      country: student.country || '',
      assessmentCurriculum: assessment.curriculum || '',
      assessmentGradeLevel: assessment.grade_level || '',
      assessmentId: assessment._id || '',
      assessmentTitle: assessment.title_ar || 'تقييم دراسي',
      assessmentType: assessment.assessment_type || 'QUIZ',
      attemptNumber: s.attempt_number || 1,
      totalPoints,
      mcqAutoScore: autoScore || s.mcq_auto_score || 0,
      essayManualScore: effectiveEssayScore,
      finalTotalScore: finalScore,
      isFinalScoreOverridden,
      scorePercentage,
      status,
      hasEssayQuestions:
        !!assessment.has_essay_questions ||
        (s.uploaded_solution_imgs && s.uploaded_solution_imgs.length > 0),
      submittedAt: s.client_submitted_at
        ? new Date(s.client_submitted_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
        : s.server_received_at
          ? new Date(s.server_received_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
          : s.createdAt
            ? new Date(s.createdAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
            : '—',
      submittedAtIso: s.client_submitted_at || s.server_received_at || s.createdAt || undefined,
      startedAt: s.server_started_at
        ? new Date(s.server_started_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
        : s.client_started_at
          ? new Date(s.client_started_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
          : s.createdAt
            ? new Date(s.createdAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
            : '—',
      startedAtIso: s.server_started_at || s.client_started_at || s.createdAt || undefined,
      elapsedTimeSec: s.elapsed_time_sec || 0,
      isSuspiciousFastSolve: !!s.is_suspicious_fast_solve,
      clockTamperDetected: !!s.clock_tamper_detected,
      answers: mappedAnswers,
      homeworkImages: (s.uploaded_solution_imgs || []).map((img: any) => ({
        questionId: img.question_id ? img.question_id.toString() : undefined,
        imageUrl: img.image_url,
        rotationDeg: Number(img.rotation_deg ?? img.rotationDeg ?? 0) || 0
      })),
      teacherFeedbackNotes: s.teacher_feedback_notes || '',
      unlinkedCustomMistakes,
      hiddenFromTeacher: !!s.hidden_from_teacher
    };
  });
}

export function buildSubmissionsUrl(options: SubmissionsQueryOptions): string {
  let url = '/api/v1/admin/submissions';
  const hasCategory = options.useActiveCategoryParams && options.hasActiveCategoryFilter;
  if (hasCategory || options.includeHidden) {
    const params = new URLSearchParams();
    if (hasCategory) {
      if (options.selectedCurriculum !== 'ALL') params.set('curriculum', options.selectedCurriculum);
      if (options.selectedCurriculum === 'GULF' && options.selectedGulfCountry !== 'ALL') {
        params.set('country', options.selectedGulfCountry);
      }
      if (options.selectedCurriculum === 'INTERNATIONAL' && options.selectedIntlDivision !== 'ALL') {
        params.set('intlDivision', options.selectedIntlDivision);
      }
      if (options.selectedGrade !== 'ALL') params.set('gradeLevel', options.selectedGrade);
      if (options.currentCurriculumHasTerms && options.selectedTerm !== 'ALL') {
        params.set('academicTerm', options.selectedTerm);
      }
      params.set('limit', '200');
    }
    if (options.includeHidden) {
      params.set('includeHidden', 'true');
    }
    url = `/api/v1/admin/submissions?${params.toString()}`;
  }
  return url;
}

@Injectable({ providedIn: 'root' })
export class GradingSubmissionsService {
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);

  getMemoryCache(): SubmissionsMemoryCacheEntry | null {
    return this.swrCache.get<SubmissionsMemoryCacheEntry>(
      SUBMISSIONS_CACHE_KEY,
      24 * 60 * 60 * 1000
    );
  }

  isMemoryCacheFresh(): boolean {
    return false;
  }

  setMemoryCache(submissions: AllQuizSubmissionItem[], stats: QuizSubmissionStats): void {
    this.swrCache.set<SubmissionsMemoryCacheEntry>(SUBMISSIONS_CACHE_KEY, {
      submissions,
      stats,
      timestamp: Date.now()
    });
  }

  updateCachedSubmissions(submissions: AllQuizSubmissionItem[]): void {
    const existing = this.getMemoryCache();
    if (existing) {
      this.swrCache.set<SubmissionsMemoryCacheEntry>(SUBMISSIONS_CACHE_KEY, {
        ...existing,
        submissions
      });
    }
  }

  clearMemoryCache(): void {
    this.swrCache.remove(SUBMISSIONS_CACHE_KEY);
  }

  fetchSubmissions(url: string): Observable<{ success: boolean; data: any }> {
    return this.http.get<{ success: boolean; data: any }>(url);
  }

  gradeSubmission(submissionId: string, payload: Record<string, any>): Observable<{ success: boolean; data: any }> {
    return this.http.post<{ success: boolean; data: any }>(`/api/v1/admin/submissions/${submissionId}/grade`, payload);
  }

  approveSubmission(submissionId: string): Observable<{ success: boolean; data?: any; message?: string }> {
    return this.http.post<{ success: boolean; data?: any; message?: string }>(
      `/api/v1/admin/submissions/${submissionId}/approve`,
      {}
    );
  }

  updateFinalScore(
    submissionId: string,
    finalTotalScore: number
  ): Observable<{ success: boolean; data?: any; message?: string }> {
    return this.http.patch<{ success: boolean; data?: any; message?: string }>(
      `/api/v1/admin/submissions/${submissionId}/final-score`,
      { final_total_score: finalTotalScore }
    );
  }

  bulkDeleteSubmissions(
    submissionIds: string[],
    mode: 'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'
  ): Observable<{
    success: boolean;
    data: { mode: 'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'; affectedCount: number; submissionIds: string[] };
  }> {
    return this.http.post<{
      success: boolean;
      data: { mode: 'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'; affectedCount: number; submissionIds: string[] };
    }>('/api/v1/admin/submissions/bulk-delete', {
      submissionIds,
      mode
    });
  }

  restoreHiddenSubmissions(
    submissionIds: string[]
  ): Observable<{
    success: boolean;
    data: { restoredCount: number; submissionIds: string[] };
  }> {
    return this.http.post<{
      success: boolean;
      data: { restoredCount: number; submissionIds: string[] };
    }>('/api/v1/admin/submissions/restore-hidden', {
      submissionIds
    });
  }
}
