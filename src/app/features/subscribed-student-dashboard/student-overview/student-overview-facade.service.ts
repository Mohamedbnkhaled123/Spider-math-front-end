import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { EMPTY, Subscription, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { UnitsSubscriptionsService } from '../../../core/services/units-subscriptions.service';
import {
  AcademicTermCode,
  curriculumHasTerms
} from '../../../core/constants/curriculum-tree.constant';
import {
  computeNextWindowTransitionDelayMs,
  computeServerClockOffsetMs,
  getAuthoritativeNowMs
} from '../../../core/utils/exam-time-window.util';
import {
  EnrolledUnitSummary,
  LeaderboardRankEntry,
  StudentCompletedGradeItem,
  StudentDueQuizItem,
  StudentLectureItem
} from './student-overview.models';
import {
  buildDueQuizzesList,
  isInProgressSubmission,
  mapApiUnitsToSummaries,
  mapUnitLecturesFromContents,
  resolveInitialStudentTerm
} from './student-overview.mappers';

@Injectable()
export class StudentOverviewFacadeService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly langService = inject(LangService);
  private readonly discoveryService = inject(PublicDiscoveryService, { optional: true });
  private readonly swrCache = inject(SwrCacheService);
  private readonly unitsService = inject(UnitsSubscriptionsService);

  private landingSub?: Subscription;
  private activeGradesSub?: Subscription;
  private unitsSubs: Subscription[] = [];
  private lectureHydrationSubs: Subscription[] = [];
  private assessmentsSubs: Subscription[] = [];
  private gradesSub?: Subscription;
  private leaderboardSub?: Subscription;
  private unitsGeneration = 0;
  private serverClockOffsetMs: number | null = null;
  private windowTransitionTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedTerm = signal<AcademicTermCode | null>(
    resolveInitialStudentTerm(this.authService.currentUser(), this.discoveryService?.curriculaTracks())
  );
  readonly isLoadingLeaderboard = signal<boolean>(false);
  readonly isLoadingActiveGrades = signal<boolean>(true);
  readonly activeGrades = signal<string[]>([]);
  readonly isLoadingUnits = signal<boolean>(true);
  readonly isLoadingQuizzes = signal<boolean>(false);
  readonly isLoadingGrades = signal<boolean>(false);
  readonly units = signal<EnrolledUnitSummary[]>([]);
  readonly lectures = signal<StudentLectureItem[]>([]);
  readonly dueQuizzes = signal<StudentDueQuizItem[]>([]);
  readonly rawAssessmentsList = signal<any[]>([]);
  readonly allMySubmissions = signal<StudentCompletedGradeItem[]>([]);
  readonly isSubmissionsSynced = signal<boolean>(false);
  readonly completedGrades = signal<StudentCompletedGradeItem[]>([]);
  readonly leaderboard = signal<LeaderboardRankEntry[]>([]);

  readonly currentUserGrade = computed(() => this.authService.currentUser()?.grade_level || 'SEC_3');
  readonly currentUserCurriculum = computed(() => this.authService.currentUser()?.curriculum || 'EGYPTIAN');
  readonly hasAcademicTerms = computed<boolean>(() =>
    curriculumHasTerms(
      this.currentUserCurriculum(),
      this.currentUserGrade(),
      this.discoveryService?.curriculaTracks()
    )
  );
  readonly isCurrentGradeActive = computed(() => this.activeGrades().includes(this.currentUserGrade()));

  readonly filteredUnits = computed(() => {
    if (!this.hasAcademicTerms()) return this.units();
    const term = this.selectedTerm();
    return this.units().filter(u => u.term === term);
  });

  readonly overallWatchPercentage = computed(() => {
    const list = this.filteredUnits();
    if (list.length === 0) return 0;
    const totalLectures = list.reduce((acc, u) => acc + u.totalLectures, 0);
    const completedLectures = list.reduce((acc, u) => acc + u.completedLectures, 0);
    return totalLectures > 0 ? Math.round((completedLectures / totalLectures) * 100) : 0;
  });

  readonly gradedCompletedGrades = computed(() =>
    this.completedGrades().filter(
      g =>
        g.score !== null &&
        g.score !== undefined &&
        g.status !== 'PENDING_REVIEW' &&
        g.status !== 'RESULT_LOCKED' &&
        !g.isResultLocked &&
        !(g as any).isPending
    )
  );

  readonly gradedCompletedCount = computed(() => this.gradedCompletedGrades().length);

  readonly averageScorePercentage = computed(() => {
    const list = this.gradedCompletedGrades();
    if (list.length === 0) return 0;
    const totalAchieved = list.reduce((acc, g) => acc + (g.score || 0), 0);
    const totalPossible = list.reduce((acc, g) => acc + (g.maxScore || 0), 0);
    return totalPossible > 0 ? Math.min(100, Math.round((totalAchieved / totalPossible) * 100)) : 0;
  });

  readonly averageScoreRating = computed(() => {
    if (this.gradedCompletedCount() === 0) {
      return { ar: 'بانتظار التصحيح', en: 'Pending Review', colorClass: 'text-amber-500' };
    }
    const pct = this.averageScorePercentage();
    if (pct >= 85) return { ar: 'ممتاز', en: 'Excellent', colorClass: 'text-emerald-500' };
    if (pct >= 75) return { ar: 'جيد جداً', en: 'Very Good', colorClass: 'text-cyan-500' };
    if (pct >= 65) return { ar: 'جيد', en: 'Good', colorClass: 'text-blue-500' };
    if (pct >= 50) return { ar: 'مقبول', en: 'Fair', colorClass: 'text-amber-500' };
    return { ar: 'يحتاج لتحسين', en: 'Needs Improvement', colorClass: 'text-rose-500' };
  });

  readonly topThreePodium = computed(() =>
    this.leaderboard().filter(e => e.rank <= 3).sort((a, b) => a.rank - b.rank)
  );
  readonly currentUserRank = computed(() => this.leaderboard().find(e => e.isCurrentUser));

  ngOnDestroy(): void {
    this.landingSub?.unsubscribe();
    this.activeGradesSub?.unsubscribe();
    this.clearTermSubscriptions();
    this.clearWindowTransitionTimer();
    this.gradesSub?.unsubscribe();
    this.leaderboardSub?.unsubscribe();
  }

  private clearWindowTransitionTimer(): void {
    if (this.windowTransitionTimer !== null) {
      clearTimeout(this.windowTransitionTimer);
      this.windowTransitionTimer = null;
    }
  }

  private clearTermSubscriptions(): void {
    this.clearWindowTransitionTimer();
    this.unitsSubs.forEach((sub) => sub.unsubscribe());
    this.unitsSubs = [];
    this.lectureHydrationSubs.forEach((sub) => sub.unsubscribe());
    this.lectureHydrationSubs = [];
    this.assessmentsSubs.forEach((sub) => sub.unsubscribe());
    this.assessmentsSubs = [];
  }

  private extractLecturesFromUnits(mappedUnits: ReadonlyArray<EnrolledUnitSummary>): StudentLectureItem[] {
    const flattened: StudentLectureItem[] = [];
    const sortedUnits = [...mappedUnits].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    sortedUnits.forEach((u) => {
      const sortedLecs = [...(u.lectures || [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
      sortedLecs.forEach((lec: any, idx: number) => {
        flattened.push({
          id: lec.id,
          order: lec.order ?? idx + 1,
          unitId: lec.unitId || u._id,
          unitTitleAr: lec.unitTitleAr || u.titleAr,
          unitTitleEn: lec.unitTitleEn || u.titleEn || u.titleAr,
          titleAr: lec.titleAr,
          titleEn: lec.titleEn,
          hasVideo: lec.hasVideo !== undefined ? lec.hasVideo : Boolean(lec.videoDurationSec && lec.videoDurationSec > 0),
          hasPdf: lec.hasPdf,
          pdfPagesCount: lec.pdfPagesCount,
          durationMinutes: lec.durationMinutes ?? 0,
          videoDurationSec: lec.videoDurationSec ?? 0,
          isWatched: !!lec.isWatched,
          watchProgressPercentage: lec.watchProgressPercentage ?? 0,
          xpReward: lec.xpReward ?? 50,
          actionUrl: lec.actionUrl || (lec.id ? `/student/units/${u._id}?lectureId=${lec.id}` : `/student/units/${u._id}`)
        });
      });
    });
    return flattened;
  }

  private syncActiveTermFromLanding(onTermSynced?: () => void): void {
    if (!this.hasAcademicTerms()) {
      this.selectedTerm.set(null);
      return;
    }
    const landingRes: any = this.discoveryService?.getLandingData?.();
    const activeTerm = landingRes?.activeAcademicTerm;
    if (activeTerm) {
      this.selectedTerm.set(activeTerm as AcademicTermCode);
    } else if (landingRes && typeof landingRes.subscribe === 'function') {
      this.landingSub?.unsubscribe();
      this.landingSub = landingRes.subscribe({
        next: (data: any) => {
          if (!this.hasAcademicTerms()) {
            this.selectedTerm.set(null);
            return;
          }
          if (data?.activeAcademicTerm && data.activeAcademicTerm !== this.selectedTerm()) {
            this.selectedTerm.set(data.activeAcademicTerm as AcademicTermCode);
            onTermSynced?.();
          }
        },
        error: () => {}
      });
    }
  }

  initialize(): void {
    this.syncActiveTermFromLanding(() => {
      const t = this.selectedTerm();
      if (this.hasAcademicTerms() && t) this.setTerm(t);
    });

    this.loadActiveGrades();
    this.fetchRealStudentData();
    this.fetchRealAssessments();
    this.fetchLeaderboard();
    this.fetchCompletedGrades();
  }

  initializeQuizzesOnly(): void {
    this.syncActiveTermFromLanding(() => {
      this.fetchRealAssessments();
    });
    this.fetchRealAssessments();
    this.fetchCompletedGrades();
  }

  initializeGradesOnly(): void {
    this.fetchCompletedGrades();
  }

  setTerm(term: AcademicTermCode | null): void {
    this.unitsGeneration++;
    this.clearTermSubscriptions();
    this.selectedTerm.set(this.hasAcademicTerms() ? (term || 'TERM_1') : null);
    this.lectures.set([]);
    this.fetchRealStudentData();
    this.fetchRealAssessments();
  }

  fetchCompletedGrades(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const cacheKey = `student_submissions_${uid}`;
    if (this.completedGrades().length === 0 && !this.isSubmissionsSynced()) {
      this.isLoadingGrades.set(true);
    }
    const fetcher$ = this.http
      .get<{ success: boolean; data: any[] }>('/api/v1/assessments/my-submissions')
      .pipe(map((res) => res?.data || []));

    this.gradesSub?.unsubscribe();
    this.gradesSub = this.swrCache.execute<any[]>(cacheKey, fetcher$, {
      onData: (list, fromCache) => {
        if (fromCache && list.length === 0) return;
        this.allMySubmissions.set(list);
        this.completedGrades.set(list.filter((s) => !isInProgressSubmission(s)));
        this.isLoadingGrades.set(false);
        if (!fromCache) {
          this.isSubmissionsSynced.set(true);
        }
        this.processDueQuizzes();
      },
      onError: () => {
        this.allMySubmissions.set([]);
        this.completedGrades.set([]);
        this.isLoadingGrades.set(false);
      },
      onFinally: () => {
        this.isSubmissionsSynced.set(true);
        this.isLoadingGrades.set(false);
        this.processDueQuizzes();
      }
    });
  }

  loadActiveGrades(): void {
    if (this.activeGrades().length === 0) {
      this.isLoadingActiveGrades.set(true);
    }
    const fetcher$ = (this.discoveryService
      ? this.discoveryService.fetchActiveGradesRaw()
      : EMPTY
    ).pipe(
        switchMap((res) => {
          const grades = res?.data?.activeGrades;
          return Array.isArray(grades) ? of(grades) : EMPTY;
        }),
        finalize(() => this.isLoadingActiveGrades.set(false))
      );

    this.activeGradesSub?.unsubscribe();
    this.activeGradesSub = this.swrCache.execute<string[]>('active_grades_list', fetcher$, {
      onData: (grades, fromCache) => {
        if (fromCache && grades.length === 0) return;
        this.activeGrades.set(grades);
        this.isLoadingActiveGrades.set(false);
      }
    });
  }

  fetchRealStudentData(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const curr = this.currentUserCurriculum();
    const grade = this.currentUserGrade();
    const hasTerms = this.hasAcademicTerms();
    const activeTerm = hasTerms ? (this.selectedTerm() || 'TERM_1') : null;
    const unitsKey = `student_units_${uid}_${curr}_${grade}_${activeTerm || 'TERMLESS'}`;
    const generation = this.unitsGeneration;

    if (this.filteredUnits().length === 0) {
      this.isLoadingUnits.set(true);
    }

    const tracks = this.discoveryService?.curriculaTracks();
    const fetcher$ = this.unitsService
      .getRawUnits({
        curriculum: curr,
        gradeLevel: grade,
        ...(activeTerm ? { term: activeTerm } : {})
      })
      .pipe(map((res) => mapApiUnitsToSummaries(res?.data || [], tracks)));

    const sub = this.swrCache.execute<EnrolledUnitSummary[]>(unitsKey, fetcher$, {
      onData: (mappedUnits, fromCache) => {
        if (generation !== this.unitsGeneration) return;
        if (fromCache) {
          if (mappedUnits.length > 0) {
            this.units.set(mappedUnits);
            this.lectures.set(this.extractLecturesFromUnits(mappedUnits));
            this.isLoadingUnits.set(false);
          }
          return;
        }
        this.isLoadingUnits.set(false);
        this.units.set(mappedUnits);
        if (mappedUnits.length === 0) {
          this.lectures.set([]);
          return;
        }
        this.hydrateUnitLectures(mappedUnits, unitsKey, generation);
      },
      onError: () => {
        if (generation !== this.unitsGeneration) return;
        this.units.set([]);
        this.lectures.set([]);
      },
      onFinally: () => {
        if (generation !== this.unitsGeneration) return;
        this.isLoadingUnits.set(false);
      }
    });
    this.unitsSubs.push(sub);
  }

  private hydrateUnitLectures(mappedUnits: EnrolledUnitSummary[], unitsKey: string, generation: number): void {
    mappedUnits.forEach((u) => {
      const sub = this.unitsService.getUnitCurriculumContents(u._id).subscribe({
        next: (cRes) => {
          if (generation !== this.unitsGeneration || !cRes?.data) return;
          const unitLectures = mapUnitLecturesFromContents(u, (cRes.data.lectures as any[]) || []);
          const videoLectures = unitLectures.filter((l) => l.hasVideo !== false);
          const isPdfOnlyUnit = unitLectures.length > 0 && videoLectures.length === 0;
          const completedCount = isPdfOnlyUnit
            ? unitLectures.filter((l) => l.isWatched).length
            : videoLectures.filter((l) => l.isWatched).length;
          const totalCount = unitLectures.length;
          const pct = isPdfOnlyUnit
            ? Math.round((completedCount / totalCount) * 100)
            : videoLectures.length > 0
              ? Math.round((completedCount / videoLectures.length) * 100)
              : 0;

          this.units.update((prevUnits) =>
            prevUnits.map((unitItem) =>
              unitItem._id === u._id
                ? {
                    ...unitItem,
                    totalLectures: totalCount,
                    completedLectures: completedCount,
                    completionPercentage: pct,
                    totalQuizzes: Math.max(unitItem.totalQuizzes || 0, (cRes.data.assessments || []).length),
                    isActive: !!cRes.data.isSubscribed,
                    subscriptionExpiresAt: undefined,
                    subscriptionExpiresAtIso: undefined,
                    isExpired: false,
                    lectures: unitLectures
                  }
                : unitItem
            )
          );

          // Always derive flattened lectures in strict unit order -> lecture order
          this.lectures.set(this.extractLecturesFromUnits(this.units()));
          this.swrCache.set(unitsKey, this.units());
        }
      });
      this.lectureHydrationSubs.push(sub);
    });
  }

  fetchRealAssessments(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const curr = this.currentUserCurriculum();
    const grade = this.currentUserGrade();
    const hasTerms = this.hasAcademicTerms();
    const activeTerm = hasTerms ? (this.selectedTerm() || 'TERM_1') : null;
    const asmsKey = `student_asms_${uid}_${curr}_${grade}_${activeTerm || 'TERMLESS'}`;
    const termQuery = activeTerm ? `&term=${activeTerm}` : '';

    if (this.dueQuizzes().length === 0) {
      this.isLoadingQuizzes.set(true);
    }

    const fetcher$ = this.http
      .get<{ success: boolean; serverNow?: string; data: any }>(`/api/v1/assessments?curriculum=${curr}&gradeLevel=${grade}${termQuery}&limit=30`)
      .pipe(
        map((res) => {
          const offset = computeServerClockOffsetMs(res?.serverNow);
          if (offset !== null) {
            this.serverClockOffsetMs = offset;
          }
          return Array.isArray(res?.data) ? res.data : (res?.data?.assessments || []);
        })
      );

    const sub = this.swrCache.execute<any[]>(asmsKey, fetcher$, {
      onData: (rawList, fromCache) => {
        if (fromCache && rawList.length === 0) return;
        this.rawAssessmentsList.set(rawList);
        this.isLoadingQuizzes.set(false);
        this.processDueQuizzes();
      },
      onError: () => {
        this.clearWindowTransitionTimer();
        this.rawAssessmentsList.set([]);
        this.dueQuizzes.set([]);
        this.isLoadingQuizzes.set(false);
      },
      onFinally: () => {
        this.isLoadingQuizzes.set(false);
      }
    });
    this.assessmentsSubs.push(sub);
  }

  processDueQuizzes(): void {
    const rawList = this.rawAssessmentsList();
    const allSubs = this.allMySubmissions().length > 0 ? this.allMySubmissions() : this.completedGrades();
    const nowMs = getAuthoritativeNowMs(this.serverClockOffsetMs);
    this.dueQuizzes.set(buildDueQuizzesList(rawList, allSubs, new Date(nowMs)));
    this.scheduleNextWindowTransition(rawList, nowMs);
  }

  private scheduleNextWindowTransition(
    rawList: ReadonlyArray<{
      available_from?: string | Date | null;
      availableFrom?: string | Date | null;
      available_until?: string | Date | null;
      availableUntil?: string | Date | null;
    }>,
    nowMs: number
  ): void {
    this.clearWindowTransitionTimer();
    const delayMs = computeNextWindowTransitionDelayMs(
      rawList.map((a) => ({
        availableFrom: a?.available_from ?? a?.availableFrom ?? null,
        availableUntil: a?.available_until ?? a?.availableUntil ?? null
      })),
      nowMs
    );
    if (delayMs === null) return;
    this.windowTransitionTimer = setTimeout(() => {
      this.windowTransitionTimer = null;
      this.processDueQuizzes();
    }, delayMs);
  }

  fetchLeaderboard(): void {
    const user = this.authService.currentUser();
    const curriculum = user?.curriculum || 'EGYPTIAN';
    const gradeLevel = user?.grade_level || 'SEC_3';
    const currentCode = user?.student_ha_code || 'HA4920';
    const lbKey = `student_lb_${curriculum}_${gradeLevel}`;

    this.isLoadingLeaderboard.set(true);

    const fetcher$ = this.http
      .get<{ success: boolean; data: { leaderboard: any[] } }>('/api/v1/gamification/leaderboard', {
        params: { curriculum, gradeLevel }
      })
      .pipe(
        switchMap((res) => {
          const apiList = res?.data?.leaderboard;
          if (apiList && apiList.length > 0) {
            const mapped: LeaderboardRankEntry[] = apiList.map((st, idx) => ({
              rank: st.rank || idx + 1,
              studentId: st.studentId || st._id,
              studentName: st.fullName,
              haCode: st.studentCode,
              totalXp: st.totalXp,
              isCurrentUser: st.studentCode === currentCode
            }));
            if (!mapped.find(m => m.isCurrentUser) && user) {
              mapped.push({
                rank: mapped.length + 1,
                studentId: user._id,
                studentName: user.full_name,
                haCode: currentCode,
                totalXp: user.total_xp ?? 0,
                isCurrentUser: true
              });
            }
            const currentUserEntry = mapped.find(m => m.isCurrentUser);
            if (currentUserEntry && this.authService.currentUser()?.total_xp !== currentUserEntry.totalXp) {
              this.authService.updateCurrentUser({ total_xp: currentUserEntry.totalXp });
            }
            return of(mapped);
          }
          if (user) {
            return of<LeaderboardRankEntry[]>([
              {
                rank: 1,
                studentId: user._id,
                studentName: user.full_name,
                haCode: currentCode,
                totalXp: user.total_xp ?? 0,
                isCurrentUser: true
              }
            ]);
          }
          return EMPTY;
        }),
        finalize(() => this.isLoadingLeaderboard.set(false))
      );

    this.leaderboardSub?.unsubscribe();
    this.leaderboardSub = this.swrCache.execute<LeaderboardRankEntry[]>(lbKey, fetcher$, {
      onData: (entries, fromCache) => {
        if (fromCache && entries.length === 0) return;
        this.leaderboard.set(entries);
        this.isLoadingLeaderboard.set(false);
      }
    });
  }
}
