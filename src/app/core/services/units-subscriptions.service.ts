import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import {
  IRawUnitCurriculumContentsDto,
  IRawUnitPackageDto,
  IUnitPackageItem,
  IWhatsAppLinkResponse
} from './units-subscriptions.models';
import { AuthService } from '../auth/auth.service';
import {
  curriculumHasTerms,
  findCurriculumByCode,
  findGradeByCode
} from '../constants/curriculum-tree.constant';
import { buildUnitSubscriptionWhatsAppLink } from '../utils/whatsapp-link.util';

@Injectable({
  providedIn: 'root'
})
export class UnitsSubscriptionsService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiBase = '/api/v1';

  /**
   * Canonical raw GET /api/v1/units endpoint shared across student, guest, and admin services.
   */
  getRawUnits(query?: {
    curriculum?: string;
    gradeLevel?: string;
    term?: string;
    type?: string;
  }): Observable<{ success: boolean; data: IRawUnitPackageDto[] }> {
    let params = new HttpParams();
    if (query?.curriculum) params = params.set('curriculum', query.curriculum);
    if (query?.gradeLevel) params = params.set('gradeLevel', query.gradeLevel);
    if (
      query?.term &&
      (!query?.curriculum || curriculumHasTerms(query.curriculum, query.gradeLevel))
    ) {
      params = params.set('term', query.term);
    }
    if (query?.type) params = params.set('type', query.type);

    return this.http.get<{ success: boolean; data: IRawUnitPackageDto[] }>(
      `${this.apiBase}/units`,
      params.keys().length > 0 ? { params } : undefined
    );
  }

  /**
   * Canonical GET /api/v1/units/:unitId/curriculum-contents endpoint shared across portals.
   */
  getUnitCurriculumContents(
    unitId: string
  ): Observable<{ success: boolean; data: IRawUnitCurriculumContentsDto }> {
    return this.http.get<{ success: boolean; data: IRawUnitCurriculumContentsDto }>(
      `${this.apiBase}/units/${unitId}/curriculum-contents`
    );
  }

  /**
   * Fetches published unit packages filtered by taxonomy query.
   */
  getUnitsCatalog(query: {
    curriculum?: string;
    gradeLevel?: string;
    term?: string;
    type?: 'STUDY_UNIT';
  }): Observable<IUnitPackageItem[]> {
    return this.getRawUnits(query).pipe(
      map((res): IUnitPackageItem[] => {
        if (!res.data || res.data.length === 0) {
          return [];
        }
        return res.data.map((u): IUnitPackageItem => ({
          _id: u._id || u.id || '',
          curriculum: u.curriculum,
          grade_level: u.grade_level,
          academic_term: curriculumHasTerms(u.curriculum, u.grade_level)
            ? u.academic_term || 'TERM_1'
            : null,
          type: (u.type as IUnitPackageItem['type']) || 'STUDY_UNIT',
          title_ar: u.title_ar,
          title_en: u.title_en || '',
          description_ar: u.description_ar || '',
          description_en: u.description_en || '',
          price_egp: u.price_egp,
          original_price_egp: u.original_price_egp,
          total_lectures_count: u.total_lectures_count || 0,
          video_lectures_count: u.video_lectures_count,
          file_lectures_count: u.file_lectures_count,
          total_questions_count: u.total_questions_count || 0,
          is_popular: u.is_popular,
          is_subscribed: u.is_subscribed || false,
          is_free_trial: u.is_free_trial || false,
          features_ar: u.features_ar || ['محاضرات تفاعلية مع حاسبة ديسموس', 'واجبات أسبوعية مصححة من المعلمة', 'بنك أسئلة ذكي واختبارات دورية'],
          features_en: u.features_en || ['Interactive lectures with Desmos', 'Weekly teacher-graded homework', 'Smart question bank & quizzes']
        }));
      }),
      catchError(() => of([]))
    );
  }

  /**
   * Requests WhatsApp subscription activation link for a specific unit package.
   * Calls POST /api/v1/subscriptions/whatsapp-request-link
   */
  requestWhatsAppSubscription(
    unitPackageId: string,
    unitMeta?: {
      titleAr?: string;
      titleEn?: string;
      curriculum?: string;
      gradeLevel?: string;
      termLabel?: string | null;
      supportPhone?: string | null;
      isArabic?: boolean;
    }
  ): Observable<IWhatsAppLinkResponse> {
    return this.http.post<{ success: boolean; data: IWhatsAppLinkResponse }>(
      `${this.apiBase}/subscriptions/whatsapp-request-link`,
      { unitPackageId }
    ).pipe(
      map(res => res.data),
      catchError(() => {
        const user = this.authService.currentUser();
        const isAr = unitMeta?.isArabic !== false;
        const studentCode = user?.student_ha_code || 'HA1001';
        const studentName = user?.full_name || (isAr ? 'طالب سبايدر ماث' : 'Spider Math Student');
        const resolvedCurr = unitMeta?.curriculum || user?.curriculum;
        const resolvedGrade = unitMeta?.gradeLevel || user?.grade_level;
        const currMeta = resolvedCurr ? findCurriculumByCode(resolvedCurr) : undefined;
        const gradeMeta =
          resolvedCurr && resolvedGrade
            ? findGradeByCode(resolvedCurr, resolvedGrade)
            : undefined;
        const unitTitle =
          (isAr ? unitMeta?.titleAr : unitMeta?.titleEn || unitMeta?.titleAr)?.trim() ||
          (isAr ? 'الوحدة الدراسية المختارة' : 'Selected Course Unit');
        const whatsappUrl = buildUnitSubscriptionWhatsAppLink(unitMeta?.supportPhone ?? null, {
          unitTitle,
          curriculumLabel: currMeta ? (isAr ? currMeta.titleAr : currMeta.titleEn) : (resolvedCurr || null),
          gradeLabel: gradeMeta ? (isAr ? gradeMeta.titleAr : gradeMeta.titleEn) : (resolvedGrade || null),
          termLabel: unitMeta?.termLabel ?? null,
          studentName,
          studentCode,
          isArabic: isAr
        });
        return of({
          whatsappUrl,
          studentCode,
          unitTitle,
          priceEgp: 350
        });
      })
    );
  }
}
