import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

import {
  ICurriculumTreeItem,
  IPublicLandingData,
  IPlacementTestResponse,
  ISubmitPlacementPayload,
  ISubmitPlacementResult,
  IUnlockPlacementPayload,
  IUnlockPlacementResult,
  ICompleteProfilePayload,
  ICompleteProfileResult,
  IGradeQuizzesResponse,
  ICurriculumTrackItemData,
  IGradeItemData
} from './public-discovery.models';
import { IPublicSocialProofResponse } from './analytics.models';
import {
  AcademicTermCode,
  CurriculumCode,
  curriculumHasTerms
} from '../constants/curriculum-tree.constant';
import { SwrCacheService } from './swr-cache.service';
import { UnitsSubscriptionsService } from './units-subscriptions.service';
import {
  buildDefaultCurriculaTracks,
  buildFallbackCurriculumTree,
  buildFallbackLandingData
} from './public-discovery.defaults';
import {
  normalizeCompleteProfileResponse,
  normalizeLandingCmsPayload,
  normalizeMyPlacementAttempt,
  normalizePlacementTestResponse
} from './public-discovery.normalizer';
import {
  resolveAvailableGradesForCurriculum,
  resolveGradeTitle
} from './curriculum-track-grades.util';
import { getPendingPlacementResult } from '../utils/pending-placement.util';

@Injectable({
  providedIn: 'root'
})
export class PublicDiscoveryService {
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly apiBase = '/api/v1';
  private readonly CMS_BUST_KEY = 'spider_cms_bust_ts';

  // Dynamic Reactive Signals for Active Grades and Curricula Tracks
  readonly activeGrades = signal<string[]>(
    this.swrCache.get<{ activeGrades: string[] }>('public_active_grades_tracks')?.activeGrades || ['SEC_3']
  );
  readonly curriculaTracks = signal<ICurriculumTrackItemData[]>(
    this.swrCache.get<{ curriculaTracks: ICurriculumTrackItemData[] }>('public_active_grades_tracks')
      ?.curriculaTracks || buildDefaultCurriculaTracks()
  );
  readonly isTracksLoaded = signal<boolean>(this.swrCache.has('public_active_grades_tracks'));

  private curriculumTree$?: Observable<ICurriculumTreeItem[]>;
  private landingData$?: Observable<IPublicLandingData>;
  private activeGrades$?: Observable<{
    activeGrades: string[];
    curriculaTracks: ICurriculumTrackItemData[];
  }>;
  private readonly unitsCatalogCache = new Map<string, Observable<any[]>>();
  private readonly gradeQuizzesCache = new Map<string, Observable<IGradeQuizzesResponse>>();

  /**
   * Fetches dynamic 5-level curriculum taxonomy tree from MongoDB.
   */
  getCurriculumTree(): Observable<ICurriculumTreeItem[]> {
    if (!this.curriculumTree$) {
      this.curriculumTree$ = this.http
        .get<{ success: boolean; data: ICurriculumTreeItem[] }>(`${this.apiBase}/public/curriculum-tree`)
        .pipe(
          map((res) => res.data),
          catchError(() => {
            this.curriculumTree$ = undefined;
            return of(buildFallbackCurriculumTree());
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }
    return this.curriculumTree$;
  }

  /**
   * Clears both the RxJS replay cache and persisted SWR cache for landing CMS data,
   * and marks a short local bust token so the admin's own browser bypasses Vercel Edge CDN.
   */
  invalidateLandingCache(): void {
    this.landingData$ = undefined;
    this.swrCache.remove('public_landing_data');
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.CMS_BUST_KEY, String(Date.now()));
      }
    } catch {}
  }

  private getLandingDataUrl(): string {
    try {
      if (typeof localStorage !== 'undefined') {
        const rawTs = localStorage.getItem(this.CMS_BUST_KEY);
        const ts = rawTs ? Number(rawTs) : 0;
        if (ts > 0 && Date.now() - ts < 10 * 60 * 1000) {
          return `${this.apiBase}/public/landing-data?_t=${ts}`;
        }
        if (rawTs) localStorage.removeItem(this.CMS_BUST_KEY);
      }
    } catch {}
    return `${this.apiBase}/public/landing-data`;
  }

  /**
   * Returns immediate default landing data for synchronous initial render (zero CLS).
   */
  getDefaultLandingData(): IPublicLandingData {
    const cached = this.swrCache.get<IPublicLandingData>('public_landing_data');
    if (cached) {
      return cached;
    }
    return {
      ...buildFallbackLandingData(),
      isAnnouncementActive: false
    };
  }

  /**
   * Fetches cached public landing CMS data (Bio, schedules, packages, testimonials).
   */
  getLandingData(): Observable<IPublicLandingData> {
    if (!this.landingData$) {
      this.landingData$ = this.http
        .get<{ success: boolean; data: any }>(this.getLandingDataUrl(), { priority: 'low' })
        .pipe(
          map((res) => normalizeLandingCmsPayload(res?.data, buildFallbackLandingData())),
          map((data) => {
            if (data.activeGrades && Array.isArray(data.activeGrades)) {
              this.activeGrades.set(data.activeGrades);
            }
            if (
              data.curriculaTracks &&
              Array.isArray(data.curriculaTracks) &&
              data.curriculaTracks.length > 0
            ) {
              this.curriculaTracks.set(data.curriculaTracks);
            }
            this.isTracksLoaded.set(true);
            this.swrCache.set('public_landing_data', data);
            this.swrCache.set('public_active_grades_tracks', {
              activeGrades: this.activeGrades(),
              curriculaTracks: this.curriculaTracks()
            });
            return data;
          }),
          catchError(() => {
            this.landingData$ = undefined;
            return of(buildFallbackLandingData());
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }
    return this.landingData$;
  }

  /**
   * Fetches live social proof counts (non-cached so admin toggles reflect immediately).
   */
  getSocialProof(): Observable<IPublicSocialProofResponse> {
    return this.http
      .get<{ success: boolean; data: IPublicSocialProofResponse }>(`${this.apiBase}/public/social-proof`)
      .pipe(
        map((res) => res?.data ?? { enabled: false, stats: null }),
        catchError(() => of({ enabled: false, stats: null }))
      );
  }

  /**
   * Canonical raw GET /api/v1/public/active-grades endpoint.
   */
  fetchActiveGradesRaw(): Observable<{
    success: boolean;
    data: { activeGrades: string[]; curriculaTracks: ICurriculumTrackItemData[] };
  }> {
    return this.http.get<{
      success: boolean;
      data: { activeGrades: string[]; curriculaTracks: ICurriculumTrackItemData[] };
    }>(`${this.apiBase}/public/active-grades`);
  }

  /**
   * Canonical raw GET /api/v1/public/placement-test/my-attempt envelope for portals.
   */
  fetchMyPlacementAttemptRaw(): Observable<{
    success: boolean;
    data: {
      scorePercentage?: number;
      score_percentage?: number;
      correctCount?: number;
      correct_count?: number;
      totalQuestions?: number;
      total_questions?: number;
      recommendation?: string;
      recommendedGrade?: string;
      recommended_grade?: string;
    } | null;
  }> {
    return this.http.get<{
      success: boolean;
      data: {
        scorePercentage?: number;
        score_percentage?: number;
        correctCount?: number;
        correct_count?: number;
        totalQuestions?: number;
        total_questions?: number;
        recommendation?: string;
        recommendedGrade?: string;
        recommended_grade?: string;
      } | null;
    }>(`${this.apiBase}/public/placement-test/my-attempt`);
  }

  /**
   * Fetches active grades and dynamic curricula tracks configured by Eng. Heba.
   */
  loadActiveGradesAndTracks(): Observable<{
    activeGrades: string[];
    curriculaTracks: ICurriculumTrackItemData[];
  }> {
    if (!this.activeGrades$) {
      this.activeGrades$ = this.fetchActiveGradesRaw()
        .pipe(
          map((res) => {
            const activeGrades = res?.data?.activeGrades || ['SEC_3'];
            const curriculaTracks = res?.data?.curriculaTracks || [];
            this.activeGrades.set(activeGrades);
            if (curriculaTracks.length > 0) {
              this.curriculaTracks.set(curriculaTracks);
            }
            this.isTracksLoaded.set(true);
            this.swrCache.set('public_active_grades_tracks', { activeGrades, curriculaTracks });
            return { activeGrades, curriculaTracks };
          }),
          catchError(() => {
            this.activeGrades$ = undefined;
            this.isTracksLoaded.set(true);
            return of({
              activeGrades: this.activeGrades(),
              curriculaTracks: this.curriculaTracks()
            });
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }
    return this.activeGrades$;
  }

  isGradeActive(code: string): boolean {
    return this.activeGrades().includes(code);
  }

  syncActiveGradesAndTracks(activeGrades: string[], curriculaTracks: ICurriculumTrackItemData[]): void {
    this.activeGrades.set(activeGrades);
    if (curriculaTracks.length > 0) {
      this.curriculaTracks.set(curriculaTracks);
    }
    this.isTracksLoaded.set(true);
    this.activeGrades$ = undefined;
    this.curriculumTree$ = undefined;
    this.landingData$ = undefined;
    this.unitsCatalogCache.clear();
    this.gradeQuizzesCache.clear();
    this.swrCache.remove('public_landing_data');
    this.swrCache.set('public_active_grades_tracks', { activeGrades, curriculaTracks });
  }

  getAvailableGradesForCurriculum(
    curr: CurriculumCode,
    activeOnly = true,
    subFilter?: string
  ): IGradeItemData[] {
    return resolveAvailableGradesForCurriculum(
      curr,
      this.curriculaTracks(),
      this.activeGrades(),
      activeOnly,
      subFilter
    );
  }

  getGradeTitle(curr: CurriculumCode, gradeCode: string, isAr: boolean): string {
    return resolveGradeTitle(curr, gradeCode, isAr, this.curriculaTracks(), this.activeGrades());
  }

  /**
   * Fetches sanitized placement exam questions for curriculum + grade + term.
   */
  getPlacementTest(
    curriculum: CurriculumCode,
    gradeLevel: string,
    term?: AcademicTermCode | null
  ): Observable<IPlacementTestResponse> {
    const tracks = this.curriculaTracks();
    const hasTerms = curriculumHasTerms(curriculum, gradeLevel, tracks);
    const effectiveTerm: AcademicTermCode | null = hasTerms ? term || 'TERM_1' : null;
    const cacheKey = `pub_placement_${curriculum}_${gradeLevel}_${hasTerms ? effectiveTerm : 'TERMLESS'}`;
    let params = new HttpParams()
      .set('curriculum', curriculum)
      .set('gradeLevel', gradeLevel);
    if (hasTerms && effectiveTerm) {
      params = params.set('term', effectiveTerm);
    }

    return this.http
      .get<{ success: boolean; data: any }>(`${this.apiBase}/public/placement-test`, { params })
      .pipe(
        map((res) => {
          const parsed = normalizePlacementTestResponse(
            res?.data,
            curriculum,
            gradeLevel,
            effectiveTerm,
            tracks
          );
          this.swrCache.set(cacheKey, parsed);
          return parsed;
        }),
        catchError(() => {
          const cached = this.swrCache.get<IPlacementTestResponse>(cacheKey);
          if (cached) return of(cached);
          return of(
            normalizePlacementTestResponse(null, curriculum, gradeLevel, effectiveTerm, tracks)
          );
        })
      );
  }

  /**
   * Fetches published unit packages for curriculum, grade, and term.
   */
  getUnitsCatalog(
    curriculum?: string,
    gradeLevel?: string,
    term?: string | null,
    type?: string
  ): Observable<any[]> {
    const effectiveTerm =
      term && (!curriculum || curriculumHasTerms(curriculum, gradeLevel, this.curriculaTracks()))
        ? term
        : undefined;
    const cacheKey = `${curriculum || ''}|${gradeLevel || ''}|${effectiveTerm || ''}|${type || ''}`;
    const cached = this.unitsCatalogCache.get(cacheKey);
    if (cached) return cached;

    const req$ = this.unitsService
      .getRawUnits({ curriculum, gradeLevel, term: effectiveTerm, type })
      .pipe(
        map((res) => {
          const data = res?.data || [];
          this.swrCache.set(`pub_units_${cacheKey}`, data);
          return data;
        }),
        catchError(() => {
          this.unitsCatalogCache.delete(cacheKey);
          const persisted = this.swrCache.get<any[]>(`pub_units_${cacheKey}`);
          return of(persisted || []);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    this.unitsCatalogCache.set(cacheKey, req$);
    return req$;
  }

  /**
   * Fetches published curriculum quizzes for a specific grade & term grouped by units.
   */
  getGradeQuizzes(
    curriculum: string,
    gradeLevel: string,
    term?: string | null
  ): Observable<IGradeQuizzesResponse> {
    const hasTerms = curriculumHasTerms(curriculum, gradeLevel, this.curriculaTracks());
    const effectiveTerm = hasTerms && term ? term : undefined;
    const cacheKey = `${curriculum}|${gradeLevel}|${effectiveTerm || ''}`;
    const cached = this.gradeQuizzesCache.get(cacheKey);
    if (cached) return cached;

    let params = new HttpParams().set('curriculum', curriculum).set('gradeLevel', gradeLevel);
    if (effectiveTerm) {
      params = params.set('term', effectiveTerm);
    }

    const req$ = this.http
      .get<{ success: boolean; data: IGradeQuizzesResponse }>(
        `${this.apiBase}/public/grade-quizzes`,
        { params }
      )
      .pipe(
        map((res) => res?.data || { units: [], generalQuizzes: [] }),
        catchError(() => {
          this.gradeQuizzesCache.delete(cacheKey);
          return of({ units: [], generalQuizzes: [] });
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    this.gradeQuizzesCache.set(cacheKey, req$);
    return req$;
  }

  getUnitContents(unitId: string): Observable<any> {
    return this.unitsService
      .getUnitCurriculumContents(unitId)
      .pipe(
        map((res) => res?.data || null),
        catchError(() => of(null))
      );
  }

  submitAnonymousPlacement(payload: ISubmitPlacementPayload): Observable<ISubmitPlacementResult> {
    return this.http
      .post<{ success: boolean; data: ISubmitPlacementResult }>(
        `${this.apiBase}/public/placement-test/submit-anonymous`,
        payload
      )
      .pipe(map((res) => res.data));
  }

  claimPlacementAttempt(attemptId: string, unlockToken?: string): Observable<ISubmitPlacementResult | null> {
    const resolvedToken = (unlockToken || getPendingPlacementResult()?.unlockToken || '').trim();
    return this.http
      .post<{ success: boolean; data: ISubmitPlacementResult }>(
        `${this.apiBase}/public/placement-test/${attemptId}/claim`,
        resolvedToken ? { unlockToken: resolvedToken } : {}
      )
      .pipe(
        map((res) => res?.data || null),
        catchError(() => of(null))
      );
  }

  getMyPlacementAttempt(): Observable<ISubmitPlacementResult | null> {
    return this.http
      .get<{ success: boolean; data: any }>(`${this.apiBase}/public/placement-test/my-attempt`)
      .pipe(
        map((res) => normalizeMyPlacementAttempt(res?.data, this.curriculaTracks())),
        catchError(() => of(null))
      );
  }

  unlockPlacement(
    attemptId: string,
    payload: IUnlockPlacementPayload
  ): Observable<IUnlockPlacementResult> {
    const resolvedToken = (payload.unlockToken || getPendingPlacementResult()?.unlockToken || '').trim();
    return this.http
      .post<{ success: boolean; data: IUnlockPlacementResult }>(
        `${this.apiBase}/public/placement-test/${attemptId}/unlock`,
        {
          ...payload,
          ...(resolvedToken ? { unlockToken: resolvedToken } : {})
        }
      )
      .pipe(map((res) => res.data));
  }

  completeStudentProfile(payload: ICompleteProfilePayload): Observable<ICompleteProfileResult> {
    return this.http
      .post<{ success: boolean; data: any }>(
        `${this.apiBase}/auth/complete-student-profile`,
        payload
      )
      .pipe(
        map((res) => normalizeCompleteProfileResponse(res.data, payload, this.curriculaTracks()))
      );
  }
}
