import { AcademicTermCode, CurriculumCode, ICurriculumTrack } from '@core/models';
import {
  AllQuizSubmissionItem,
  QuestionAnswerDetail,
  QuizSubmissionStats,
  StudentQuizGroup
} from '../interactive-grading-studio.models';
import {
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  normalizeAcademicTermCode,
  normalizeCountryCode,
  normalizeCurriculumCode
} from '../../shared/admin-curriculum-catalog.service';
import { normalizeTextAnswer } from '../../shared/admin-math-answer.util';
import { StudentQuizSummaryEntry } from '../submissions-feed-views/submissions-feed-views.component';

export interface SubmissionCategoryFilterCriteria {
  selectedCurriculum: 'ALL' | CurriculumCode;
  selectedGulfCountry: 'ALL' | AdminGulfCountryCode;
  selectedIntlDivision: 'ALL' | AdminIntlDivisionCode;
  selectedGrade: string;
  selectedTerm: 'ALL' | AcademicTermCode;
  currentCurriculumHasTerms: boolean;
  tracks: ICurriculumTrack[];
  detectIntlDivision: (gradeCode: string) => AdminIntlDivisionCode | null;
}

export interface SubmissionFilterableItem {
  curriculum?: string | null;
  gradeLevel?: string | null;
  academicTerm?: string | null;
  country?: string | null;
  assessmentCurriculum?: string | null;
  assessmentGradeLevel?: string | null;
}

export function matchesSubmissionCategoryFilter(
  item: SubmissionFilterableItem,
  criteria: SubmissionCategoryFilterCriteria
): boolean {
  const rawCurr = item.assessmentCurriculum || item.curriculum || '';
  const normCurr = normalizeCurriculumCode(rawCurr);
  const rawGrade = (item.assessmentGradeLevel || item.gradeLevel || '').trim();
  const normCountry = normalizeCountryCode(item.country);
  const normTerm = normalizeAcademicTermCode(item.academicTerm);

  if (criteria.selectedCurriculum !== 'ALL' && normCurr !== criteria.selectedCurriculum) {
    return false;
  }

  if (criteria.selectedCurriculum === 'GULF' && criteria.selectedGulfCountry !== 'ALL') {
    const gulfTrack = criteria.tracks.find((t) => t.code === 'GULF');
    const customGradeMeta = gulfTrack?.grades.find((g) => g.code === rawGrade && g.isCustom);
    const gradeMatchesCountry = Boolean(
      customGradeMeta?.countryCode && customGradeMeta.countryCode === criteria.selectedGulfCountry
    );
    if (normCountry !== criteria.selectedGulfCountry && !gradeMatchesCountry) {
      return false;
    }
  }

  if (criteria.selectedCurriculum === 'INTERNATIONAL' && criteria.selectedIntlDivision !== 'ALL') {
    if (criteria.detectIntlDivision(rawGrade) !== criteria.selectedIntlDivision) {
      return false;
    }
  }

  if (criteria.selectedGrade !== 'ALL' && rawGrade !== criteria.selectedGrade) {
    return false;
  }

  if (criteria.currentCurriculumHasTerms && criteria.selectedTerm !== 'ALL') {
    if (normTerm !== criteria.selectedTerm) {
      return false;
    }
  }

  return true;
}

export function buildStudentQuizSummaryMap(
  submissions: AllQuizSubmissionItem[]
): Map<string, StudentQuizSummaryEntry> {
  const map = new Map<string, StudentQuizSummaryEntry>();
  for (const s of submissions) {
    const key = s.studentId || s.haCode || s.studentName;
    const entry = map.get(key) || {
      total: 0,
      published: 0,
      pending: 0,
      inProgress: 0,
      studentName: s.studentName,
      haCode: s.haCode
    };
    entry.total += 1;
    if (s.status === 'PUBLISHED') {
      entry.published += 1;
    } else if (s.status === 'PENDING') {
      entry.pending += 1;
    } else if (s.status === 'IN_PROGRESS') {
      entry.inProgress += 1;
    }
    map.set(key, entry);
  }
  return map;
}

export function buildStudentQuizGroups(
  submissions: AllQuizSubmissionItem[],
  searchQueryRaw: string,
  statusFilter: 'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS'
): StudentQuizGroup[] {
  const map = new Map<string, StudentQuizGroup>();
  const query = normalizeTextAnswer(searchQueryRaw.trim().toLowerCase());

  for (const sub of submissions) {
    const key = sub.studentId || sub.haCode || sub.studentName;
    let group = map.get(key);
    if (!group) {
      group = {
        studentKey: key,
        studentId: sub.studentId,
        haCode: sub.haCode,
        studentName: sub.studentName,
        gradeLevel: sub.gradeLevel,
        curriculum: sub.curriculum,
        academicTerm: sub.academicTerm,
        country: sub.country,
        parentPhone: sub.parentPhone,
        totalQuizzes: 0,
        publishedQuizzes: 0,
        pendingQuizzes: 0,
        inProgressQuizzes: 0,
        quizzes: []
      };
      map.set(key, group);
    }

    group.totalQuizzes += 1;
    if (sub.status === 'PUBLISHED') {
      group.publishedQuizzes += 1;
    } else if (sub.status === 'PENDING') {
      group.pendingQuizzes += 1;
    } else if (sub.status === 'IN_PROGRESS') {
      group.inProgressQuizzes += 1;
    }
    group.quizzes.push(sub);
  }

  let groups = Array.from(map.values());

  for (const g of groups) {
    g.quizzes.sort((a, b) => (b.attemptNumber || 1) - (a.attemptNumber || 1));
  }

  if (statusFilter === 'PENDING') {
    groups = groups.filter((g) => g.pendingQuizzes > 0);
  } else if (statusFilter === 'PUBLISHED') {
    groups = groups.filter((g) => g.publishedQuizzes > 0 && g.pendingQuizzes === 0);
  } else if (statusFilter === 'IN_PROGRESS') {
    groups = groups.filter((g) => g.inProgressQuizzes > 0);
  }

  if (query) {
    groups = groups.filter((g) => {
      const nameMatch = normalizeTextAnswer(g.studentName.toLowerCase()).includes(query);
      const codeMatch = normalizeTextAnswer(g.haCode.toLowerCase()).includes(query);
      const phoneMatch = g.parentPhone
        ? normalizeTextAnswer(g.parentPhone.toLowerCase()).includes(query)
        : false;
      const quizMatch = g.quizzes.some((q) =>
        normalizeTextAnswer(q.assessmentTitle.toLowerCase()).includes(query)
      );
      return nameMatch || codeMatch || phoneMatch || quizMatch;
    });
  }

  groups.sort((a, b) => {
    if (b.pendingQuizzes !== a.pendingQuizzes) {
      return b.pendingQuizzes - a.pendingQuizzes;
    }
    if (b.totalQuizzes !== a.totalQuizzes) {
      return b.totalQuizzes - a.totalQuizzes;
    }
    return a.studentName.localeCompare(b.studentName, 'ar');
  });

  return groups;
}

export function resolveEssayDecisionPoints(
  q: QuestionAnswerDetail,
  decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM',
  customScore?: number
): number {
  if (decision === 'FULL') return q.points;
  if (decision === 'HALF') return Math.round((q.points / 2) * 10) / 10;
  if (decision === 'ZERO') return 0;
  const raw =
    typeof customScore === 'number' && !isNaN(customScore)
      ? customScore
      : Number(q.pointsEarned ?? 0);
  return Math.max(0, Math.min(q.points, Math.round(raw * 10) / 10));
}

export function buildGradedEssayAnswersPayload(
  answers: QuestionAnswerDetail[]
): Array<{ question_id: string; points_earned: number; decision: string; teacher_note: string }> {
  return (answers || [])
    .filter((a) => a.questionType === 'ESSAY_PHOTO' && a.questionId && !a.isPendingManualGrading)
    .map((a) => ({
      question_id: a.questionId!,
      points_earned: a.pointsEarned,
      decision: a.gradingDecision || 'ZERO',
      teacher_note: (a.teacherNote || '').trim()
    }));
}

export function buildCustomMistakeCasesPayload(
  sub: AllQuizSubmissionItem
): Array<{ question_id?: string; error_note: string; youtube_solution_url: string | null }> {
  const perQuestion = (sub.answers || [])
    .filter((a) => {
      const hasNote = Boolean((a.teacherNote || '').trim());
      const hasUrl = Boolean((a.youtubeSolutionUrl || '').trim());
      return Boolean(a.questionId) && (hasNote || hasUrl);
    })
    .map((a) => ({
      question_id: a.questionId!,
      error_note: (a.teacherNote || '').trim(),
      youtube_solution_url: a.youtubeSolutionUrl?.trim() || null
    }));

  const unlinked = (sub.unlinkedCustomMistakes || [])
    .filter((m) => Boolean((m.errorNote || '').trim() || (m.youtubeSolutionUrl || '').trim()))
    .map((m) => ({
      error_note: (m.errorNote || '').trim(),
      youtube_solution_url: m.youtubeSolutionUrl?.trim() || null
    }));

  return [...perQuestion, ...unlinked];
}

export function recalculateSubmissionTotalsForApproval(sub: AllQuizSubmissionItem): void {
  const autoScore = (sub.answers || [])
    .filter((a) => a.questionType !== 'ESSAY_PHOTO')
    .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);
  const hasGradedEssay = (sub.answers || []).some(
    (a) => a.questionType === 'ESSAY_PHOTO' && !a.isPendingManualGrading
  );
  const essayAnswersScore = (sub.answers || [])
    .filter((a) => a.questionType === 'ESSAY_PHOTO')
    .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);
  const effectiveEssay = hasGradedEssay
    ? Math.round(essayAnswersScore * 100) / 100
    : Math.round((Number(sub.essayManualScore) || 0) * 100) / 100;
  const freshTotal = Math.round((autoScore + effectiveEssay) * 100) / 100;
  const effectiveFinal = sub.isFinalScoreOverridden
    ? Math.round(Number(sub.finalTotalScore) * 100) / 100
    : freshTotal;
  sub.mcqAutoScore = autoScore;
  sub.essayManualScore = effectiveEssay;
  sub.finalTotalScore = effectiveFinal;
  sub.scorePercentage =
    sub.totalPoints > 0 ? Math.round((effectiveFinal / sub.totalPoints) * 100) : 0;
}

export function applyBulkDeleteStateUpdate(
  currentList: AllQuizSubmissionItem[],
  currentStats: QuizSubmissionStats,
  affectedIds: Set<string>,
  affectedCount: number,
  mode: 'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE',
  showHiddenSubmissions: boolean
): { nextList: AllQuizSubmissionItem[]; nextStats: QuizSubmissionStats } {
  const nextList =
    mode === 'PERMANENT_DELETE' || !showHiddenSubmissions
      ? currentList.filter((s) => !affectedIds.has(s.id))
      : currentList.map((s) => (affectedIds.has(s.id) ? { ...s, hiddenFromTeacher: true } : s));

  const visibleRemaining = nextList.filter((s) => !s.hiddenFromTeacher);
  const nextStats: QuizSubmissionStats = {
    ...currentStats,
    totalSubmissions:
      mode === 'PERMANENT_DELETE'
        ? Math.max(0, currentStats.totalSubmissions - affectedCount)
        : Math.max(
            visibleRemaining.length,
            Math.max(0, currentStats.totalSubmissions - (showHiddenSubmissions ? 0 : affectedCount))
          ),
    hiddenCount:
      mode === 'HIDE_FROM_TEACHER'
        ? (currentStats.hiddenCount ?? 0) + affectedCount
        : Math.max(0, (currentStats.hiddenCount ?? 0) - nextList.length + visibleRemaining.length)
  };
  return { nextList, nextStats };
}
