import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { PLATFORM_ID } from '@angular/core';
import { of, throwError } from 'rxjs';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { SwrCacheService } from '../../core/services/swr-cache.service';
import { AuthService } from '../../core/auth/auth.service';
import { OfflineSyncQueueService } from '../../core/offline-db/offline-sync-queue.service';
import { QuizCacheService } from '../../core/offline-db/quiz-cache.service';

import { StudentOverviewComponent } from './student-overview/student-overview.component';
import { SubmissionFeedbackViewerComponent } from './submission-feedback-viewer/submission-feedback-viewer.component';
import { UnitStudyWorkspaceComponent } from './unit-study-workspace/unit-study-workspace.component';
import { AssessmentAttemptViewComponent } from './assessment-attempt-view/assessment-attempt-view.component';
import { InactiveDashboardComponent } from '../inactive-student-portal/inactive-dashboard/inactive-dashboard.component';
import { ChildAcademicMonitorComponent } from '../parent-dashboard/child-academic-monitor/child-academic-monitor.component';

describe('Phase 5 Portals Deliverable & Behavioral Contract Verification', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('1. Student Overview SWR Keys, Enrolled Unit Cards & Coming Soon Modal', () => {
    let fixture: ComponentFixture<StudentOverviewComponent>;
    let component: StudentOverviewComponent;
    let httpMock: HttpTestingController;
    let swrCache: SwrCacheService;
    let authService: AuthService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [StudentOverviewComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      swrCache = TestBed.inject(SwrCacheService);
      authService = TestBed.inject(AuthService);
    });

    afterEach(() => {
      authService.currentUser.set(null);
    });

    it('restores cached student_units_* synchronously and preserves cached units on network error', () => {
      authService.setSession('tok', {
        _id: 'std_swr_1',
        full_name: 'Student One',
        email: 's1@test.edu',
        role: 'STUDENT',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        academic_term: 'TERM_1'
      });

      const unitsKey = 'student_units_std_swr_1_EGYPTIAN_SEC_3_TERM_1';
      swrCache.set(unitsKey, [
        {
          _id: 'unit_cached_1',
          titleAr: 'وحدة الجبر المخزنة',
          titleEn: 'Cached Algebra Unit',
          descriptionAr: 'وصف',
          descriptionEn: 'Desc',
          type: 'STUDY_UNIT',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          term: 'TERM_1',
          totalLectures: 4,
          completedLectures: 2,
          completionPercentage: 50,
          totalQuizzes: 1,
          completedQuizzes: 0,
          isActive: true
        }
      ]);

      fixture = TestBed.createComponent(StudentOverviewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Immediate 0ms SWR hydration before any HTTP response
      expect(component.units().length).toBe(1);
      expect(component.units()[0]._id).toBe('unit_cached_1');
      expect(fixture.nativeElement.querySelector('[data-testid="enrolled-unit-card"]')).toBeTruthy();

      // Simulate network error on units fetch — cached units must NOT flash empty
      const unitsReqs = httpMock.match((r) => r.url.startsWith('/api/v1/units'));
      unitsReqs.forEach((r) => r.flush('error', { status: 500, statusText: 'Server Error' }));
      fixture.detectChanges();

      expect(component.units().length).toBe(1);
      expect(component.units()[0]._id).toBe('unit_cached_1');
    });

    it('opens shared ComingSoonModalComponent when clicking an empty unit card', () => {
      fixture = TestBed.createComponent(StudentOverviewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      component.handleUnitClick({
        _id: 'unit_empty_1',
        titleAr: 'وحدة قيد التجهيز',
        titleEn: 'Upcoming Unit',
        totalLectures: 0,
        totalQuizzes: 0
      });
      fixture.detectChanges();

      expect(component.showComingSoonModal()).toBeTrue();
      expect(fixture.nativeElement.querySelector('[data-testid="coming-soon-backdrop"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="coming-soon-title"]')?.textContent)
        .toContain('وحدة قيد التجهيز');
    });

    it('clears stale TERM_1 lectures on term switch, cancels late TERM_1 responses, and hydrates cached TERM_2 lectures', () => {
      authService.setSession('tok', {
        _id: 'std_term_1',
        full_name: 'Term Switcher',
        email: 'term@test.edu',
        role: 'STUDENT',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        academic_term: 'TERM_1'
      });

      const term1UnitsKey = 'student_units_std_term_1_EGYPTIAN_SEC_3_TERM_1';
      const term2UnitsKey = 'student_units_std_term_1_EGYPTIAN_SEC_3_TERM_2';
      swrCache.set(term1UnitsKey, [
        {
          _id: 'unit_t1',
          titleAr: 'وحدة ترم 1',
          titleEn: 'Term 1 Unit',
          descriptionAr: '',
          descriptionEn: '',
          type: 'STUDY_UNIT',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          term: 'TERM_1',
          totalLectures: 1,
          completedLectures: 0,
          completionPercentage: 0,
          totalQuizzes: 0,
          completedQuizzes: 0,
          isActive: true,
          lectures: [
            {
              id: 'lec_t1',
              order: 1,
              titleAr: 'محاضرة ترم 1',
              durationMinutes: 10,
              isWatched: false,
              watchProgressPercentage: 0,
              actionUrl: '/student/units/unit_t1?lectureId=lec_t1'
            }
          ]
        }
      ]);
      swrCache.set(term2UnitsKey, [
        {
          _id: 'unit_t2',
          titleAr: 'وحدة ترم 2',
          titleEn: 'Term 2 Unit',
          descriptionAr: '',
          descriptionEn: '',
          type: 'STUDY_UNIT',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          term: 'TERM_2',
          totalLectures: 1,
          completedLectures: 1,
          completionPercentage: 100,
          totalQuizzes: 0,
          completedQuizzes: 0,
          isActive: true,
          lectures: [
            {
              id: 'lec_t2',
              order: 1,
              titleAr: 'محاضرة ترم 2',
              durationMinutes: 15,
              isWatched: true,
              watchProgressPercentage: 100,
              actionUrl: '/student/units/unit_t2?lectureId=lec_t2'
            }
          ]
        }
      ]);

      fixture = TestBed.createComponent(StudentOverviewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      expect(component.lectures().map((l) => l.id)).toEqual(['lec_t1']);
      const term1Req = httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1');

      // Switch to TERM_2 before TERM_1 network finishes
      component.setTerm('TERM_2');
      fixture.detectChanges();

      // TERM_1 in-flight request must be cancelled and TERM_2 cached lectures hydrated immediately
      expect(term1Req.cancelled).toBeTrue();
      expect(component.units().map((u) => u._id)).toEqual(['unit_t2']);
      expect(component.lectures().map((l) => l.id)).toEqual(['lec_t2']);

      // When TERM_2 returns empty from server, stale lectures must clear to []
      const term2Req = httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2');
      term2Req.flush({ success: true, data: [] });
      fixture.detectChanges();
      expect(component.units()).toEqual([]);
      expect(component.lectures()).toEqual([]);
    });
  });

  describe('2. Submission Feedback Viewer SWR Key & Shared YouTube Solution Modal', () => {
    let fixture: ComponentFixture<SubmissionFeedbackViewerComponent>;
    let component: SubmissionFeedbackViewerComponent;
    let httpMock: HttpTestingController;
    let swrCache: SwrCacheService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [SubmissionFeedbackViewerComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap({ id: 'sub_swr_42' }),
                queryParamMap: convertToParamMap({})
              }
            }
          }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      swrCache = TestBed.inject(SwrCacheService);
    });

    it('hydrates sub_feedback_${id} from SWR cache and opens shared YouTube solution modal', () => {
      swrCache.set('sub_feedback_sub_swr_42', {
        submissionId: 'sub_swr_42',
        assessmentTitleAr: 'اختبار التفاضل',
        assessmentTitleEn: 'Calculus Quiz',
        unitTitleAr: 'الوحدة الأولى',
        resultVisibility: 'PUBLISHED_TO_STUDENT_AND_PARENT',
        finalTotalScore: 9,
        maxScore: 10,
        scorePercentage: 90,
        customMistakeCases: [],
        essaySolutionImages: [],
        questionsReview: [
          {
            questionId: 'q1',
            questionOrder: 1,
            questionType: 'MCQ',
            questionText: '2 + 2 = ?',
            options: ['3', '4'],
            selectedOptionIndex: 0,
            correctOptionIndex: 1,
            isCorrect: false,
            points: 1,
            pointsEarned: 0,
            youtubeSolutionUrl: 'https://youtu.be/AOtzdDq7vrI'
          }
        ]
      });

      fixture = TestBed.createComponent(SubmissionFeedbackViewerComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Hydrated immediately from SWR key sub_feedback_sub_swr_42
      expect(component.isLoading()).toBeFalse();
      expect(component.feedback().assessmentTitleAr).toBe('اختبار التفاضل');

      // Open YouTube solution modal and verify shared YoutubeSolutionModalComponent renders video container
      component.openInPlatformSolution('https://youtu.be/AOtzdDq7vrI', 'شرح السؤال 1');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-video-container"]')).toBeTruthy();

      // Clean up background revalidation request
      const req = httpMock.expectOne('/api/v1/assessments/submissions/sub_swr_42/feedback');
      req.flush({ success: true, data: component.feedback() });
    });

    it('triggers sessionStorage celebration modal once on network revalidation (not on SWR cache hit) and clears loadError on retry', () => {
      sessionStorage.clear();
      swrCache.set('sub_feedback_sub_swr_42', {
        submissionId: 'sub_swr_42',
        assessmentTitleAr: 'اختبار',
        resultVisibility: 'PUBLISHED_TO_STUDENT_AND_PARENT',
        finalTotalScore: 9,
        maxScore: 10,
        scorePercentage: 90,
        customMistakeCases: [],
        essaySolutionImages: [],
        questionsReview: []
      });

      fixture = TestBed.createComponent(SubmissionFeedbackViewerComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Cache hit alone must NOT fire celebration modal yet
      expect(component.isCelebrationOpen()).toBeFalse();

      // Network revalidation fires celebration modal once and sets sessionStorage flag
      const req1 = httpMock.expectOne('/api/v1/assessments/submissions/sub_swr_42/feedback');
      req1.flush({
        success: true,
        data: {
          submissionId: 'sub_swr_42',
          resultVisibility: 'PUBLISHED_TO_STUDENT_AND_PARENT',
          finalTotalScore: 9,
          maxScore: 10,
          questionsReview: [],
          customMistakeCases: [],
          essaySolutionImages: []
        }
      });
      expect(component.isCelebrationOpen()).toBeTrue();
      expect(sessionStorage.getItem('sm_celebration_shown_sub_swr_42')).toBe('true');

      // Closing modal and re-fetching must NOT re-open celebration modal and must clear prior loadError
      component.closeCelebration();
      component.loadError.set('خطأ مؤقت');
      component.fetchFeedback('sub_swr_42');
      const req2 = httpMock.expectOne('/api/v1/assessments/submissions/sub_swr_42/feedback');
      req2.flush({
        success: true,
        data: {
          submissionId: 'sub_swr_42',
          resultVisibility: 'PUBLISHED_TO_STUDENT_AND_PARENT',
          finalTotalScore: 9,
          maxScore: 10,
          questionsReview: [],
          customMistakeCases: [],
          essaySolutionImages: []
        }
      });
      expect(component.isCelebrationOpen()).toBeFalse();
      expect(component.loadError()).toBeNull();
    });
  });

  describe('3. Unit Study Workspace Unified Assessment CTA & SWR Key', () => {
    let fixture: ComponentFixture<UnitStudyWorkspaceComponent>;
    let component: UnitStudyWorkspaceComponent;
    let httpMock: HttpTestingController;
    let swrCache: SwrCacheService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [UnitStudyWorkspaceComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      swrCache = TestBed.inject(SwrCacheService);
    });

    it('hydrates unit_contents_${id} via SWR and renders compact & full assessment CTAs for all attempt states', () => {
      swrCache.set('unit_contents_unit_cta_1', {
        unitId: 'unit_cta_1',
        titleAr: 'وحدة التكامل',
        titleEn: 'Integration Unit',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        isSubscribed: true,
        lectures: [
          {
            _id: 'lec_1',
            order: 1,
            titleAr: 'الدرس الأول',
            titleEn: 'Lesson 1',
            durationMinutes: 20,
            encryptedVideoId: 'AOtzdDq7vrI',
            isPrintAllowed: false,
            watchPercentage: 50,
            isCompleted: false,
            hasAssessment: true,
            assessmentId: 'asm_in_prog',
            isAccessible: true
          }
        ],
        assessments: [
          {
            _id: 'asm_in_prog',
            titleAr: 'كويز قيد الحل',
            titleEn: 'In Progress Quiz',
            assessmentType: 'QUIZ',
            totalPoints: 10,
            timeLimitMinutes: 20,
            maxAttempts: 2,
            studentAttemptStatus: {
              completedAttemptsCount: 0,
              inProgressSubmissionId: 'sub_prog_1',
              timeWindowState: 'OPEN'
            }
          },
          {
            _id: 'asm_upcoming',
            titleAr: 'كويز قادم',
            titleEn: 'Upcoming Quiz',
            assessmentType: 'QUIZ',
            totalPoints: 10,
            timeLimitMinutes: 20,
            maxAttempts: 1,
            studentAttemptStatus: {
              completedAttemptsCount: 0,
              timeWindowState: 'UPCOMING'
            }
          }
        ]
      });

      fixture = TestBed.createComponent(UnitStudyWorkspaceComponent);
      component = fixture.componentInstance;
      component.loadUnitCurriculum('unit_cta_1');
      fixture.detectChanges();

      expect(component.isLoading()).toBeFalse();
      expect(component.workspaceData().assessments.length).toBe(2);
      const htmlText = (fixture.nativeElement.textContent || '') as string;
      expect(htmlText).toContain('استئناف المحاولة');
      expect(htmlText).toContain('يُفتح قريباً');

      // Flush background requests
      httpMock.match('/api/v1/units/unit_cta_1/curriculum-contents').forEach((r) => r.flush({ success: true, data: {} }));
      httpMock.match('/api/v1/lectures/lec_1/secure-playback').forEach((r) => r.flush({ success: true, data: {} }));
    });

    it('preserves user PDF tab across SWR background revalidation without duplicate secure-playback calls and forwards returnToHome from grid CTA', async () => {
      swrCache.set('unit_contents_unit_swr_tab', {
        unitId: 'unit_swr_tab',
        titleAr: 'وحدة التفاضل',
        titleEn: 'Diff Unit',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        isSubscribed: true,
        lectures: [
          {
            _id: 'lec_tab_1',
            order: 1,
            titleAr: 'الدرس الأول',
            titleEn: 'Lesson 1',
            durationMinutes: 20,
            encryptedVideoId: 'AOtzdDq7vrI',
            googleDrivePdfFileId: 'drive_pdf_1',
            isPrintAllowed: false,
            watchPercentage: 0,
            isCompleted: false,
            hasAssessment: false,
            isAccessible: true
          }
        ],
        assessments: [
          {
            _id: 'asm_grid_home',
            titleAr: 'اختبار الشبكة',
            titleEn: 'Grid Quiz',
            assessmentType: 'QUIZ',
            totalPoints: 10,
            timeLimitMinutes: 20,
            maxAttempts: 1,
            studentAttemptStatus: {
              completedAttemptsCount: 0,
              timeWindowState: 'OPEN'
            }
          }
        ]
      });

      fixture = TestBed.createComponent(UnitStudyWorkspaceComponent);
      component = fixture.componentInstance;
      component.loadUnitCurriculum('unit_swr_tab');
      fixture.detectChanges();

      // First secure-playback call happens on cache hydration
      const playbackReqs1 = httpMock.match('/api/v1/lectures/lec_tab_1/secure-playback');
      expect(playbackReqs1.length).toBe(1);
      playbackReqs1[0].flush({ success: true, data: { videoId: 'AOtzdDq7vrI' } });

      // User switches to PDF tab before SWR network response returns
      component.setTab('pdf');
      expect(component.activeTab()).toBe('pdf');

      const unitReq = httpMock.expectOne('/api/v1/units/unit_swr_tab/curriculum-contents');
      unitReq.flush({
        success: true,
        data: {
          unit: { _id: 'unit_swr_tab', title_ar: 'وحدة التفاضل' },
          isSubscribed: true,
          lectures: [
            {
              _id: 'lec_tab_1',
              order_index: 1,
              lecture_title_ar: 'الدرس الأول',
              youtube_video_id: 'AOtzdDq7vrI',
              google_drive_pdf_id: 'drive_pdf_1'
            }
          ],
          assessments: [
            {
              _id: 'asm_grid_home',
              title_ar: 'اختبار الشبكة',
              assessment_type: 'QUIZ',
              total_points: 10,
              time_limit_minutes: 20,
              max_attempts: 1,
              studentAttemptStatus: { completedAttemptsCount: 0, timeWindowState: 'OPEN' }
            }
          ]
        }
      });
      fixture.detectChanges();

      // PDF tab must remain active and no duplicate secure-playback request should fire
      expect(component.activeTab()).toBe('pdf');
      expect(httpMock.match('/api/v1/lectures/lec_tab_1/secure-playback').length).toBe(0);

      // Verify returnToHome is forwarded end-to-end from <app-unit-assessments-grid> CTA button
      const route = TestBed.inject(ActivatedRoute);
      spyOn(route.snapshot.queryParamMap, 'get').and.callFake((k: string) => (k === 'returnToHome' ? 'true' : null));
      spyOn(component.confirmDialogService, 'confirm').and.returnValue(Promise.resolve(true));
      const router = TestBed.inject(Router);
      const navSpy = spyOn(router, 'navigate');

      fixture = TestBed.createComponent(UnitStudyWorkspaceComponent);
      component = fixture.componentInstance;
      component.loadUnitCurriculum('unit_swr_tab');
      fixture.detectChanges();

      const gridStartBtn = fixture.nativeElement.querySelector('#assessments-section button') as HTMLButtonElement | null;
      expect(gridStartBtn).toBeTruthy();
      gridStartBtn!.click();
      await fixture.whenStable();
      expect(navSpy).toHaveBeenCalledWith(['/student/assessments', 'asm_grid_home'], {
        queryParams: { returnToHome: 'true' }
      });

      httpMock.match('/api/v1/units/unit_swr_tab/curriculum-contents').forEach((r) => r.flush({ success: true, data: {} }));
      httpMock.match('/api/v1/lectures/lec_tab_1/secure-playback').forEach((r) => r.flush({ success: true, data: {} }));
    });
  });

  describe('4. Assessment Attempt View Shared Timer, Question Card & Error/Offline Invariants', () => {
    let fixture: ComponentFixture<AssessmentAttemptViewComponent>;
    let component: AssessmentAttemptViewComponent;
    let quizCache: QuizCacheService;
    let syncQueue: OfflineSyncQueueService;
    let router: Router;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [AssessmentAttemptViewComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap({ id: 'asm_phase5_test' }),
                queryParamMap: convertToParamMap({})
              }
            }
          }
        ]
      }).compileComponents();

      quizCache = TestBed.inject(QuizCacheService);
      syncQueue = TestBed.inject(OfflineSyncQueueService);
      router = TestBed.inject(Router);
    });

    it('renders shared ExamTimerBadgeComponent and ExamQuestionCardComponent and blocks manual submit when unanswered', async () => {
      spyOn(quizCache, 'startAndCache').and.returnValue(
        of({
          assessmentId: 'asm_phase5_test',
          title: 'اختبار التحقق',
          durationMinutes: 30,
          elapsedSeconds: 0,
          selectedAnswers: {},
          uploadedImages: [],
          clientStartedAt: new Date().toISOString(),
          cachedAt: Date.now(),
          lastSavedAt: Date.now(),
          isCompleted: false,
          questions: [
            {
              _id: 'q_1',
              question_order: 1,
              question_type: 'MCQ',
              question_text_ar: 'ما ناتج 3 × 4؟',
              question_text_en: '3 x 4?',
              options: [
                { option_index: 0, text_ar: '10', text_en: '10' },
                { option_index: 1, text_ar: '12', text_en: '12' }
              ],
              points: 2
            }
          ]
        })
      );

      fixture = TestBed.createComponent(AssessmentAttemptViewComponent);
      component = fixture.componentInstance;
      quizCache.activeQuiz.set({
        assessmentId: 'asm_phase5_test',
        title: 'اختبار التحقق',
        durationMinutes: 30,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: {},
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });
      fixture.detectChanges();

      // Shared timer badge & question card are mounted
      expect(fixture.nativeElement.querySelector('[data-testid="exam-timer-display"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-mcq-section"]')).toBeTruthy();

      // Toggling timer visibility hides display and renders hidden chip
      (fixture.nativeElement.querySelector('[data-testid="exam-timer-toggle-btn"]') as HTMLElement).click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-timer-hidden-chip"]')).toBeTruthy();

      // Attempting manual submit with unanswered question sets warning banner and does NOT submit
      await component.submitAssessment(false);
      fixture.detectChanges();
      expect(component.isSubmissionCompleted()).toBeFalse();
      expect(fixture.nativeElement.querySelector('[data-testid="exam-warning-banner"]')).toBeTruthy();
    });

    it('preserves MAX_ATTEMPTS_EXCEEDED feedback redirect on start error', () => {
      const navSpy = spyOn(router, 'navigate');
      spyOn(quizCache, 'startAndCache').and.returnValue(
        throwError(() => ({
          error: {
            error: {
              code: 'MAX_ATTEMPTS_EXCEEDED',
              details: { latestSubmissionId: 'sub_prev_99' }
            }
          }
        }))
      );

      fixture = TestBed.createComponent(AssessmentAttemptViewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      expect(navSpy).toHaveBeenCalledWith(['/student/submissions', 'sub_prev_99', 'feedback']);
      expect(syncQueue).toBeTruthy();
    });

    it('auto-transitions Module 1 to locked Module 2 on timer expiration and queues submission offline when online POST fails', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      const navSpy = spyOn(router, 'navigate');
      const transitionSpy = spyOn(quizCache, 'transitionToModule2').and.callFake(async () => {
        quizCache.elapsedSeconds.set(0);
        return undefined;
      });
      const completeSpy = spyOn(quizCache, 'completeQuizLocally').and.resolveTo({
        assessmentId: 'asm_phase5_test',
        title: 'اختبار بمودولين',
        durationMinutes: 70,
        questions: [],
        elapsedSeconds: 45,
        module1ElapsedSeconds: 30,
        selectedAnswers: { q_m1: 1, q_m2: 0 },
        textAnswers: {},
        uploadedImages: [],
        clientStartedAt: '2026-01-01T00:00:00.000Z',
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: true,
        idempotencyKey: 'idem_multi_1'
      });
      const clearSpy = spyOn(quizCache, 'clearQuiz').and.resolveTo();
      const queueSpy = spyOn(syncQueue, 'queueAttempt').and.resolveTo();

      spyOn(quizCache, 'startAndCache').and.returnValue(
        of({
          assessmentId: 'asm_phase5_test',
          title: 'اختبار بمودولين',
          durationMinutes: 70,
          isMultiModule: true,
          module1DurationMinutes: 35,
          module2DurationMinutes: 35,
          currentModule: 1,
          module1Locked: false,
          elapsedSeconds: 0,
          selectedAnswers: {},
          uploadedImages: [],
          clientStartedAt: '2026-01-01T00:00:00.000Z',
          cachedAt: Date.now(),
          lastSavedAt: Date.now(),
          isCompleted: false,
          questions: [
            {
              _id: 'q_m1',
              question_order: 1,
              question_type: 'MCQ',
              module_index: 1,
              question_text_ar: 'سؤال موديول 1',
              question_text_en: 'Module 1 Question',
              options: [
                { option_index: 0, text_ar: 'A', text_en: 'A' },
                { option_index: 1, text_ar: 'B', text_en: 'B' }
              ],
              points: 1
            },
            {
              _id: 'q_m2',
              question_order: 2,
              question_type: 'MCQ',
              module_index: 2,
              question_text_ar: 'سؤال موديول 2',
              question_text_en: 'Module 2 Question',
              options: [
                { option_index: 0, text_ar: 'C', text_en: 'C' },
                { option_index: 1, text_ar: 'D', text_en: 'D' }
              ],
              points: 1
            }
          ]
        })
      );

      fixture = TestBed.createComponent(AssessmentAttemptViewComponent);
      component = fixture.componentInstance;
      quizCache.activeQuiz.set({
        assessmentId: 'asm_phase5_test',
        title: 'اختبار بمودولين',
        durationMinutes: 70,
        isMultiModule: true,
        module1DurationMinutes: 35,
        module2DurationMinutes: 35,
        currentModule: 1,
        module1Locked: false,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: {},
        uploadedImages: [],
        clientStartedAt: '2026-01-01T00:00:00.000Z',
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false,
        idempotencyKey: 'idem_multi_1'
      });
      quizCache.elapsedSeconds.set(0);
      fixture.detectChanges();

      expect(component.currentModule()).toBe(1);
      expect(component.isModule1Locked()).toBeFalse();

      // Trigger Module 1 timer expiration via monotonic elapsedSeconds -> auto transition to Module 2 & lock Module 1
      quizCache.elapsedSeconds.set(35 * 60);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.currentModule()).toBe(2);
      expect(component.isModule1Locked()).toBeTrue();
      expect(transitionSpy).toHaveBeenCalledWith('asm_phase5_test');
      // Module 1 expiration must NOT prematurely auto-submit Module 2
      expect(component.isSubmissionCompleted()).toBeFalse();
      expect(completeSpy).not.toHaveBeenCalled();

      // Now expire Module 2 timer -> auto-submit with offline queue fallback when POST fails
      quizCache.elapsedSeconds.set(35 * 60);
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();
      const postReq = httpMock.expectOne('/api/v1/assessments/asm_phase5_test/sync-submission');
      postReq.error(new ProgressEvent('network_error'));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();

      expect(completeSpy).toHaveBeenCalled();
      expect(queueSpy).toHaveBeenCalled();
      expect(clearSpy).toHaveBeenCalledWith('asm_phase5_test');
      expect(component.isSubmissionCompleted()).toBeTrue();
      expect(navSpy).toHaveBeenCalledWith(['/student/submissions', 'asm_phase5_test', 'feedback'], undefined);
      quizCache.elapsedSeconds.set(0);
    });
  });

  describe('5. Inactive Dashboard Shared Modals, Pricing Util & SWR Keys', () => {
    let fixture: ComponentFixture<InactiveDashboardComponent>;
    let component: InactiveDashboardComponent;
    let swrCache: SwrCacheService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [
          InactiveDashboardComponent,
          TranslocoTestingModule.forRoot({
            langs: { en: {}, ar: {} },
            translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
          })
        ],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([])
        ]
      }).compileComponents();

      swrCache = TestBed.inject(SwrCacheService);
    });

    it('restores inactive_my_placement from SWR, computes unit discounts via shared pricing util, and wires shared modals', () => {
      swrCache.set('inactive_my_placement', {
        score: 8,
        percentage: 80,
        academicLevelBadgeAr: '80%',
        academicLevelBadgeEn: '80%',
        strengths: [],
        weaknesses: [],
        teacherRecommendationAr: '',
        teacherRecommendationEn: ''
      });

      fixture = TestBed.createComponent(InactiveDashboardComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      expect(component.placementReport()?.percentage).toBe(80);
      expect(component.hasDiscount({ price_egp: 150, original_price_egp: 200 })).toBeTrue();
      expect(component.getDiscountPct({ price_egp: 150, original_price_egp: 200 })).toBe(25);
      expect(component.getOriginalPrice({ price_egp: 150, discount_percentage: 25 })).toBe(200);

      // Shared ComingSoonModalComponent opens for empty units
      component.triggerComingSoon('الوحدة الأولى');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="coming-soon-backdrop"]')).toBeTruthy();

      // Shared YoutubeSolutionModalComponent opens when trial lecture has videoEmbedId
      component.openTrialLecture({
        _id: 'trial_vid_1',
        titleAr: 'حصة تجريبية بالفيديو',
        titleEn: 'Video Trial',
        durationMinutes: 30,
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1',
        descriptionAr: 'وصف',
        descriptionEn: 'Desc',
        is_free_trial: true,
        videoEmbedId: 'AOtzdDq7vrI'
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-video-container"]')).toBeTruthy();
    });
  });

  describe('6. Child Academic Monitor Read-Only Enrolled Cards, Submissions Report & SWR Key', () => {
    let fixture: ComponentFixture<ChildAcademicMonitorComponent>;
    let component: ChildAcademicMonitorComponent;
    let httpMock: HttpTestingController;
    let swrCache: SwrCacheService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [ChildAcademicMonitorComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      swrCache = TestBed.inject(SwrCacheService);
    });

    it('restores child_report_${studentId} from SWR, renders read-only EnrolledUnitCard, and opens shared YouTube modal', () => {
      swrCache.set('child_report_child_swr_7', {
        studentId: 'child_swr_7',
        studentName: 'علي حسن',
        haCode: 'HA7777',
        presence: {
          isOnline: true,
          lastSeenAt: null,
          activityTextAr: 'متصل بالمنصة الآن',
          activityTextEn: 'Online now',
          lastActiveTextAr: 'متصل الآن',
          lastActiveTextEn: 'Online now'
        },
        overallWatchPercentage: 60,
        totalXp: 350,
        units: [
          {
            unitId: 'u_parent_1',
            unitTitleAr: 'وحدة الهندسة',
            unitTitleEn: 'Geometry Unit',
            watchPercentage: 60,
            completedLectures: 3,
            totalLectures: 5,
            subscriptionExpiresAt: 'ساري',
            isExpired: false,
            lectures: [
              {
                lectureId: 'lec_p1',
                order: 1,
                titleAr: 'الدرس 1',
                titleEn: 'Lesson 1',
                durationMinutes: 20,
                videoDurationSec: 1200,
                isCompleted: true,
                watchPercentage: 100
              }
            ]
          }
        ],
        submissions: [
          {
            submissionId: 'sub_p1',
            assessmentTitleAr: 'واجب الهندسة 1',
            assessmentTitleEn: 'Geometry HW 1',
            unitTitleAr: 'وحدة الهندسة',
            unitTitleEn: 'Geometry Unit',
            category: 'HOMEWORK',
            scorePercentage: 80,
            finalTotalScore: 8,
            maxScore: 10,
            gradedAt: '',
            status: 'PUBLISHED',
            isPendingReview: false,
            isInProgress: false,
            mistakeCases: [
              {
                questionOrder: 2,
                errorNote: 'راجع قانون المساحة',
                youtubeSolutionUrl: 'https://youtu.be/AOtzdDq7vrI'
              }
            ]
          }
        ]
      });

      fixture = TestBed.createComponent(ChildAcademicMonitorComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('childId', 'child_swr_7');
      fixture.detectChanges();

      // Immediate SWR render with shared EnrolledUnitCard in read-only mode
      expect(component.report()?.haCode).toBe('HA7777');
      const unitCard = fixture.nativeElement.querySelector('[data-testid="enrolled-unit-card"]') as HTMLElement;
      expect(unitCard).toBeTruthy();

      // Expand lectures inside parent card — read-only mode must have 0 student navigation links
      (fixture.nativeElement.querySelector('[data-testid="enrolled-unit-toggle-lectures"]') as HTMLElement).click();
      fixture.detectChanges();
      const lectureList = fixture.nativeElement.querySelector('[data-testid="enrolled-unit-lectures-list"]') as HTMLElement;
      expect(lectureList).toBeTruthy();
      expect(lectureList.querySelectorAll('a').length).toBe(0);

      // Opening YouTube solution renders shared YoutubeSolutionModalComponent
      component.openYoutubeSolution('https://youtu.be/AOtzdDq7vrI');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="youtube-video-container"]')).toBeTruthy();

      // Flush background report fetch
      const req = httpMock.expectOne('/api/v1/parent/child/child_swr_7/full-report');
      req.flush({ success: true, data: null });
    });

    it('cancels stale in-flight Child A report request and resets unit expansion & submissions review modal when switching to Child B', () => {
      fixture = TestBed.createComponent(ChildAcademicMonitorComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('childId', 'child_A');
      fixture.detectChanges();

      const reqA = httpMock.expectOne('/api/v1/parent/child/child_A/full-report');
      component.expandedUnitId.set('unit_child_A');

      // Switch to Child B before Child A finishes
      fixture.componentRef.setInput('childId', 'child_B');
      fixture.detectChanges();

      // Child A request must be cancelled and unit expansion reset
      expect(reqA.cancelled).toBeTrue();
      expect(component.expandedUnitId()).toBeNull();

      // Child B finishes -> displays Child B's report
      const reqB = httpMock.expectOne('/api/v1/parent/child/child_B/full-report');
      reqB.flush({
        success: true,
        data: {
          student: { studentId: 'child_B', fullName: 'سارة محمد', studentCode: 'HA2022', totalXp: 900 },
          presence: { isOnline: true },
          attendanceMetrics: { overallWatchPercentage: 95 },
          units: [],
          submissions: [
            {
              submissionId: 'sub_B_1',
              titleAr: 'اختبار سارة',
              unitTitleAr: 'وحدة سارة',
              scorePercentage: 100,
              finalTotalScore: 10,
              totalPoints: 10,
              mistakeCases: []
            }
          ]
        }
      });
      fixture.detectChanges();

      expect(component.report()?.studentId).toBe('child_B');
      expect(component.report()?.haCode).toBe('HA2022');
      expect((fixture.nativeElement.textContent || '') as string).toContain('اختبار سارة');
    });
  });
});
