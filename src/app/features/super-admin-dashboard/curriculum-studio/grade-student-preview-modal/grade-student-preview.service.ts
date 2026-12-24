import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { AcademicTermCode, CurriculumCode } from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { AssessmentItem } from '../../assessment-studio/assessment-studio.models';
import { AssessmentStudioService } from '../../assessment-studio/services/assessment-studio.service';
import { UnitsSubscriptionsService } from '../../../../core/services/units-subscriptions.service';
import {
  GradePreviewLectureItem,
  GradePreviewQuizItem,
  GradePreviewUnitGroup,
  GradeStudentPreviewData,
  mergeGradePreviewQuizzes
} from './grade-student-preview-modal.models';

interface RawUnitSummary {
  readonly id: string;
  readonly order: number;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly isPublished: boolean;
}

@Injectable({ providedIn: 'root' })
export class GradeStudentPreviewService {
  private readonly http = inject(HttpClient);
  private readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly assessmentStudioService = inject(AssessmentStudioService);
  private readonly unitsService = inject(UnitsSubscriptionsService);

  loadGradePreview(
    curriculum: CurriculumCode,
    gradeLevel: string,
    activeAcademicTerm: AcademicTermCode
  ): Observable<GradeStudentPreviewData> {
    if (!gradeLevel) {
      return of({
        curriculum,
        gradeLevel: '',
        term: activeAcademicTerm,
        units: [],
        quizzes: []
      });
    }

    const hasTerms = curriculumHasTerms(curriculum, gradeLevel, this.catalog.curriculaTracks());
    const unitsTermQuery = hasTerms ? `&term=${activeAcademicTerm}` : '';
    const adminAsmTermQuery = hasTerms ? `&academicTerm=${activeAcademicTerm}` : '';

    const units$ = this.http
      .get<{ success: boolean; data: any[] }>(
        `/api/v1/units?curriculum=${encodeURIComponent(curriculum)}&gradeLevel=${encodeURIComponent(gradeLevel)}${unitsTermQuery}`
      )
      .pipe(map((res) => this.mapUnitSummaries(res?.data || [])));

    const gradeAssessments$ = this.http
      .get<{ success: boolean; data: any[] }>(
        `/api/v1/admin/assessments?curriculum=${encodeURIComponent(curriculum)}&gradeLevel=${encodeURIComponent(gradeLevel)}${adminAsmTermQuery}`
      )
      .pipe(
        map((res) => (Array.isArray(res?.data) ? res.data : [])),
        catchError(() => of([] as any[]))
      );

    return forkJoin({ rawUnits: units$, rawGradeAssessments: gradeAssessments$ }).pipe(
      switchMap(({ rawUnits, rawGradeAssessments }) => {
        const unitById = new Map<string, RawUnitSummary>();
        rawUnits.forEach((u) => unitById.set(u.id, u));

        const scopedRawGradeAssessments = hasTerms
          ? rawGradeAssessments.filter((doc) => {
              const unitId = this.extractUnitPackageId(doc);
              return !unitId || unitById.has(unitId);
            })
          : rawGradeAssessments;

        if (rawUnits.length === 0) {
          const gradeQuizzes = scopedRawGradeAssessments.map((doc) =>
            this.mapAssessmentDocToQuiz(doc, curriculum, gradeLevel, activeAcademicTerm)
          );
          return of<GradeStudentPreviewData>({
            curriculum,
            gradeLevel,
            term: activeAcademicTerm,
            units: [],
            quizzes: mergeGradePreviewQuizzes(gradeQuizzes, [])
          });
        }

        const contentRequests = rawUnits.map((unit) =>
          this.unitsService
            .getUnitCurriculumContents(unit.id)
            .pipe(
              map((res) => ({ unit, data: (res?.data as Record<string, any>) || null })),
              catchError(() => of({ unit, data: null }))
            )
        );

        return forkJoin(contentRequests).pipe(
          map((unitPayloads) => {
            const unitGroups: GradePreviewUnitGroup[] = [];
            const unitQuizzes: GradePreviewQuizItem[] = [];

            for (const { unit, data } of unitPayloads) {
              const rawLectures: any[] = Array.isArray(data?.['lectures']) ? data['lectures'] : [];
              const rawUnitAssessments: any[] = Array.isArray(data?.['assessments']) ? data['assessments'] : [];

              const mappedUnitQuizzes = rawUnitAssessments.map((doc) =>
                this.mapAssessmentDocToQuiz(
                  doc,
                  curriculum,
                  gradeLevel,
                  activeAcademicTerm,
                  unit
                )
              );
              unitQuizzes.push(...mappedUnitQuizzes);

              const lectures = rawLectures
                .map((lec, idx) => this.mapLectureDoc(lec, idx, unit, mappedUnitQuizzes))
                .sort((a, b) => a.order - b.order);

              unitGroups.push({
                id: unit.id,
                order: unit.order,
                titleAr: unit.titleAr,
                titleEn: unit.titleEn,
                isPublished: unit.isPublished,
                lectures
              });
            }

            const gradeQuizzes = scopedRawGradeAssessments.map((doc) => {
              const unitId = this.extractUnitPackageId(doc);
              const unitMeta = unitId ? unitById.get(unitId) : undefined;
              return this.mapAssessmentDocToQuiz(
                doc,
                curriculum,
                gradeLevel,
                activeAcademicTerm,
                unitMeta
              );
            });

            const mergedQuizzes = mergeGradePreviewQuizzes(unitQuizzes, gradeQuizzes);
            const enrichedUnits = this.attachQuizLinksToLectures(unitGroups, mergedQuizzes);

            return {
              curriculum,
              gradeLevel,
              term: activeAcademicTerm,
              units: enrichedUnits,
              quizzes: mergedQuizzes
            };
          })
        );
      })
    );
  }

  private extractUnitPackageId(doc: any): string | null {
    const raw = doc?.unit_package_id;
    if (!raw) return null;
    if (typeof raw === 'object') {
      return (raw._id || raw.id || '').toString() || null;
    }
    return raw.toString() || null;
  }

  fetchLecturePlaybackToken(lectureId: string): Observable<string | null> {
    if (!lectureId) return of(null);
    return this.http
      .get<{ success: boolean; data?: { videoId?: string; sessionVideoToken?: string } }>(
        `/api/v1/lectures/${encodeURIComponent(lectureId)}/secure-playback`
      )
      .pipe(
        map((res) => res?.data?.videoId || res?.data?.sessionVideoToken || null),
        catchError(() => of(null))
      );
  }

  private mapUnitSummaries(rawList: any[]): RawUnitSummary[] {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .map((u: any, idx: number) => ({
        id: (u._id || u.id || '').toString(),
        order: u.order_index ?? u.order ?? idx + 1,
        titleAr: (u.title_ar || u.titleAr || '').trim(),
        titleEn: (u.title_en || u.titleEn || '').trim(),
        isPublished: u.is_published !== undefined ? !!u.is_published : true
      }))
      .filter((u) => Boolean(u.id))
      .sort((a, b) => a.order - b.order);
  }

  private mapLectureDoc(
    l: any,
    idx: number,
    unit: RawUnitSummary,
    unitQuizzes: readonly GradePreviewQuizItem[]
  ): GradePreviewLectureItem {
    const id = (l._id || l.id || '').toString();
    const order = l.order_index ?? l.order ?? idx + 1;
    const primaryPdf = Array.isArray(l.pdf_materials) && l.pdf_materials.length > 0 ? l.pdf_materials[0] : null;
    const pdfFileId = (
      primaryPdf?.id?.toString() ||
      primaryPdf?._id?.toString() ||
      l.google_drive_pdf_id ||
      l.pdf_drive_file_id ||
      primaryPdf?.storage_file_id ||
      (l.hasPdf === true ? 'primary' : '')
    ).toString();
    const videoSource = (
      l.youtube_video_id ||
      l.youtube_url ||
      l.encrypted_video_id ||
      l.encryptedVideoId ||
      ''
    ).toString();
    const rawDurationSec = Number(l.video_duration_sec || 0);
    const hasVideo = l.hasVideo !== undefined ? Boolean(l.hasVideo) : Boolean(videoSource || rawDurationSec > 0);
    const durationMinutes = hasVideo
      ? rawDurationSec > 0
        ? Math.max(1, Math.round(rawDurationSec / 60))
        : Number(l.duration_minutes || 0)
      : 0;
    const videoDurationSec = hasVideo ? rawDurationSec || durationMinutes * 60 : 0;

    const matchedQuiz = unitQuizzes.find((q) => q.lectureId === id);
    const linkedAssessmentId =
      (l.linked_assessment_id || l.assessmentId || matchedQuiz?.id || null)?.toString() || null;

    return {
      id,
      unitId: unit.id,
      unitTitleAr: unit.titleAr,
      unitTitleEn: unit.titleEn,
      order,
      titleAr: (l.lecture_title_ar || l.title_ar || l.title || '').trim(),
      titleEn: (l.lecture_title_en || l.title_en || '').trim(),
      hasVideo,
      videoSource,
      videoDurationSec,
      durationMinutes,
      pdfFileId,
      isPrintAllowed:
        l.is_print_allowed !== undefined
          ? !!l.is_print_allowed
          : Boolean(primaryPdf?.is_print_allowed),
      isFree: Boolean(l.is_free ?? l.isFree ?? l.is_free_trial ?? l.isFreeTrial),
      isPublished: l.is_published !== undefined ? !!l.is_published : true,
      linkedAssessmentId
    };
  }

  private mapAssessmentDocToQuiz(
    doc: any,
    curriculum: CurriculumCode,
    gradeLevel: string,
    term: AcademicTermCode,
    unitMeta?: RawUnitSummary
  ): GradePreviewQuizItem {
    const resolvedCurr = doc.curriculum || curriculum;
    const resolvedGrade = doc.grade_level || doc.gradeLevel || gradeLevel;
    const hasTerms = curriculumHasTerms(resolvedCurr, resolvedGrade, this.catalog.curriculaTracks());
    const mapped: AssessmentItem = this.assessmentStudioService.mapDocToAssessmentItem({
      ...doc,
      curriculum: resolvedCurr,
      grade_level: resolvedGrade,
      academic_term: hasTerms ? (doc.academic_term || doc.term || term) : null
    });

    const unitObj = typeof doc.unit_package_id === 'object' && doc.unit_package_id ? doc.unit_package_id : null;
    const lecObj = typeof doc.lecture_id === 'object' && doc.lecture_id ? doc.lecture_id : null;

    const unitTitleAr = (unitMeta?.titleAr || unitObj?.title_ar || mapped.unitTitle || '').trim();
    const unitTitleEn = (unitMeta?.titleEn || unitObj?.title_en || '').trim();
    const lectureTitleAr = (lecObj?.lecture_title_ar || mapped.lectureTitle || '').trim();
    const lectureTitleEn = (lecObj?.lecture_title_en || '').trim();

    const rawType = (mapped.assessmentType || mapped.type || 'QUIZ').toUpperCase();
    const assessmentType: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' =
      rawType === 'HOMEWORK'
        ? 'HOMEWORK'
        : rawType === 'COMPREHENSIVE_EXAM'
          ? 'COMPREHENSIVE_EXAM'
          : 'QUIZ';

    return {
      id: mapped.id,
      unitId: mapped.unitId || unitMeta?.id || null,
      unitTitleAr,
      unitTitleEn,
      lectureId: mapped.lectureId || null,
      lectureTitleAr,
      lectureTitleEn,
      titleAr: mapped.titleAr || '',
      titleEn: mapped.titleEn || '',
      assessmentType,
      isPlacementTest: Boolean(mapped.isPlacementTest),
      questionsCount: mapped.questions.length,
      durationMinutes: mapped.durationMinutes,
      isPublished: mapped.isPublished,
      isFree: Boolean(mapped.isFree),
      assessmentItem: {
        ...mapped,
        unitId: mapped.unitId || unitMeta?.id || null,
        unitTitle: mapped.unitTitle || unitTitleAr || null,
        lectureTitle: mapped.lectureTitle || lectureTitleAr || null
      }
    };
  }

  private attachQuizLinksToLectures(
    units: GradePreviewUnitGroup[],
    quizzes: readonly GradePreviewQuizItem[]
  ): GradePreviewUnitGroup[] {
    const quizByLectureId = new Map<string, string>();
    quizzes.forEach((q) => {
      if (q.lectureId && !quizByLectureId.has(q.lectureId)) {
        quizByLectureId.set(q.lectureId, q.id);
      }
    });

    return units.map((unit) => ({
      ...unit,
      lectures: unit.lectures.map((lec) => ({
        ...lec,
        linkedAssessmentId: lec.linkedAssessmentId || quizByLectureId.get(lec.id) || null
      }))
    }));
  }
}
