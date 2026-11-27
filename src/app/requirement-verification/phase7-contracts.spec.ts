import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { SwrCacheService } from '../core/services/swr-cache.service';
import { ConfirmDialogService } from '../core/services/confirm-dialog.service';
import { resolveRoleMismatchAction } from '../features/auth/login-page/login-page.util';
import { CurriculumStudioComponent } from '../features/super-admin-dashboard/curriculum-studio/curriculum-studio.component';
import { AssessmentStudioService } from '../features/super-admin-dashboard/assessment-studio/services/assessment-studio.service';
import { GradingSubmissionsService } from '../features/super-admin-dashboard/interactive-grading-studio/services/grading-submissions.service';
import { InteractiveGradingStudioComponent } from '../features/super-admin-dashboard/interactive-grading-studio/interactive-grading-studio.component';
import { StudentsAdminApiService } from '../features/super-admin-dashboard/students-subscriptions-devices/services/students-admin-api.service';
import { StudentAccountModalsComponent } from '../features/super-admin-dashboard/students-subscriptions-devices/student-account-modals/student-account-modals.component';
import { StudentsSubscriptionsDevicesComponent } from '../features/super-admin-dashboard/students-subscriptions-devices/students-subscriptions-devices.component';
import { SuperAdminDashboardComponent } from '../features/super-admin-dashboard/super-admin-dashboard.component';
import { AssessmentAttemptViewComponent } from '../features/subscribed-student-dashboard/assessment-attempt-view/assessment-attempt-view.component';

describe('Phase 7 Requirements & Contracts Verification', () => {
  describe('Section 7 #4: Unified SwrCacheService & Logout Cache Clearing', () => {
    let authService: AuthService;
    let swrCache: SwrCacheService;
    let assessmentApi: AssessmentStudioService;
    let gradingApi: GradingSubmissionsService;
    let studentsApi: StudentsAdminApiService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      localStorage.clear();
      sessionStorage.clear();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      authService = TestBed.inject(AuthService);
      swrCache = TestBed.inject(SwrCacheService);
      assessmentApi = TestBed.inject(AssessmentStudioService);
      gradingApi = TestBed.inject(GradingSubmissionsService);
      studentsApi = TestBed.inject(StudentsAdminApiService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    it('should clear assessment, grading, and admin unit caches on AuthService.clearSession() while preserving device UUID', () => {
      localStorage.setItem('spider_math_device_uuid', 'dev-uuid-keep-123');
      localStorage.setItem('spider_math_dev_trust_token', 'trust-token-keep-456');

      assessmentApi.setCachedAssessments('EGYPTIAN', 'SEC_3', 'TERM_1', [{ id: 'a1' } as any]);
      gradingApi.setMemoryCache([{ id: 's1' } as any], {
        totalSubmissions: 1,
        publishedCount: 1,
        pendingReviewCount: 0,
        inProgressCount: 0
      });

      studentsApi.fetchDatabaseUnits().subscribe();
      httpMock.expectOne('/api/v1/admin/units').flush({ success: true, data: [{ _id: 'u1' }] });

      expect(assessmentApi.getCachedAssessments('EGYPTIAN', 'SEC_3', 'TERM_1')).toBeTruthy();
      expect(gradingApi.getMemoryCache()).toBeTruthy();
      expect(swrCache.get('admin_database_units')).toBeTruthy();

      authService.clearSession();

      expect(assessmentApi.getCachedAssessments('EGYPTIAN', 'SEC_3', 'TERM_1')).toBeNull();
      expect(gradingApi.getMemoryCache()).toBeNull();
      expect(swrCache.get('admin_database_units')).toBeNull();
      expect(localStorage.getItem('spider_math_device_uuid')).toBe('dev-uuid-keep-123');
      expect(localStorage.getItem('spider_math_dev_trust_token')).toBe('trust-token-keep-456');
    });
  });

  describe('Section 7 #3: Real HTTP Error Handling (No Fake Optimistic Success)', () => {
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [
          CurriculumStudioComponent,
          StudentAccountModalsComponent,
          StudentsSubscriptionsDevicesComponent,
          InteractiveGradingStudioComponent,
          SuperAdminDashboardComponent
        ],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      httpMock = TestBed.inject(HttpTestingController);
    });

    it('should emit error toast and NOT mutate unit publish/delete state on HTTP error in CurriculumStudio', () => {
      const fixture: ComponentFixture<CurriculumStudioComponent> =
        TestBed.createComponent(CurriculumStudioComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('units', []);
      fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('selectedGrade', 'SEC_3');
      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.detectChanges();
      httpMock.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      const toasts: Array<{ text: string; type: string }> = [];
      comp.toastTriggered.subscribe((t) => toasts.push(t));
      const updatedSpy = spyOn(comp.unitUpdated, 'emit');
      const deletedSpy = spyOn(comp.unitDeleted, 'emit');

      const unit: any = { id: 'u_err_1', titleAr: 'وحدة اختبار', isPublished: false, lectures: [], assessments: [] };
      comp.togglePublish(unit);
      httpMock.expectOne('/api/v1/admin/units/u_err_1').flush(
        { message: 'فشل تحديث النشر' },
        { status: 500, statusText: 'Server Error' }
      );
      expect(updatedSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');

      comp.deleteUnit(unit);
      comp.proceedConfirm();
      httpMock.expectOne('/api/v1/admin/units/u_err_1').flush(
        { message: 'فشل الحذف' },
        { status: 500, statusText: 'Server Error' }
      );
      expect(deletedSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');
    });

    it('should emit error toast and NOT emit studentUpdated on HTTP error in StudentsSubscriptionsDevices', () => {
      const fixture = TestBed.createComponent(StudentsSubscriptionsDevicesComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('studentsList', []);
      fixture.componentRef.setInput('pendingDevices', []);
      fixture.componentRef.setInput('availableUnits', []);
      fixture.detectChanges();
      httpMock.match(() => true).forEach((r) => r.flush({ success: true, data: [] }));

      const toasts: Array<{ text: string; type: string }> = [];
      comp.toastTriggered.subscribe((t) => toasts.push(t));
      const studentSpy = spyOn(comp.studentUpdated, 'emit');
      const student: any = { id: 'stu_1', name: 'أحمد', subscriptionStatus: 'ACTIVE', isLeaderboardHidden: false };

      comp.updateStatus(student, 'FROZEN');
      httpMock.expectOne('/api/v1/admin/subscriptions/stu_1/status').flush(
        { message: 'فشل التحديث' },
        { status: 500, statusText: 'Server Error' }
      );
      expect(studentSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');

      comp.toggleLeaderboard(student);
      httpMock.expectOne('/api/v1/admin/gamification/adjust-xp').flush(
        { message: 'فشل تعديل لوحة الشرف' },
        { status: 500, statusText: 'Server Error' }
      );
      expect(studentSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');
    });

    it('should keep grading modal open and emit error toast on HTTP error in InteractiveGradingStudio.submitGrading', () => {
      const fixture = TestBed.createComponent(InteractiveGradingStudioComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('pendingSubmissions', []);
      fixture.detectChanges();
      httpMock.match(() => true).forEach((r) => r.flush({ success: true, data: [] }));

      const toasts: Array<{ text: string; type: string }> = [];
      comp.toastTriggered.subscribe((t) => toasts.push(t));
      const submitSpy = spyOn(comp.gradingSubmitted, 'emit');

      comp.currentGradingItem.set({
        id: 'sub_err_1',
        studentName: 'سارة',
        awardedScore: 15,
        maxScore: 20,
        generalTeacherNote: 'ممتاز',
        mistakes: [],
        status: 'PENDING'
      } as any);
      comp.isGradingModalOpen.set(true);

      comp.publishFinalGrade();
      httpMock.expectOne('/api/v1/admin/submissions/sub_err_1/grade').flush(
        { message: 'تعذر حفظ الدرجة' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(comp.isSubmittingCanvasGrade()).toBeFalse();
      expect(comp.isGradingModalOpen()).toBeTrue();
      expect(submitSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');
    });

    it('should emit error toast on purgeFinishedTermHomework HTTP error in SuperAdminDashboard', () => {
      const fixture = TestBed.createComponent(SuperAdminDashboardComponent);
      const comp = fixture.componentInstance;
      spyOn((comp as any).dataService, 'purgeFinishedTermHomework').and.returnValue(
        throwError(() => ({ error: { message: 'فشل تفريغ الصور' } }))
      );

      comp.purgeFinishedTermHomework();

      expect(comp.isPurgingHomework()).toBeFalse();
      expect(comp.toastMessage()?.type).toBe('error');
      expect(comp.toastMessage()?.text).toContain('فشل تفريغ الصور');
    });

    it('should emit error toast and NOT mutate XP or close modal on HTTP error in StudentAccountModals.submitXpAdjustment', () => {
      const fixture = TestBed.createComponent(StudentAccountModalsComponent);
      const comp = fixture.componentInstance;
      const student: any = { id: 'stu_xp_1', name: 'محمود', totalXp: 250 };
      fixture.componentRef.setInput('xpStudent', student);
      fixture.componentRef.setInput('defaultXpAmount', 75);
      fixture.detectChanges();

      const toasts: Array<{ text: string; type: string }> = [];
      comp.toastTriggered.subscribe((t) => toasts.push(t));
      const updatedSpy = spyOn(comp.studentUpdated, 'emit');
      const closedSpy = spyOn(comp.xpClosed, 'emit');

      comp.submitXpAdjustment();
      httpMock.expectOne('/api/v1/admin/gamification/adjust-xp').flush(
        { message: 'فشل تعديل النقاط' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(comp.isSubmittingXp()).toBeFalse();
      expect(updatedSpy).not.toHaveBeenCalled();
      expect(closedSpy).not.toHaveBeenCalled();
      expect(toasts[toasts.length - 1]?.type).toBe('error');
      expect(toasts[toasts.length - 1]?.text).toContain('فشل تعديل النقاط');
    });
  });

  describe('Section 7 #1: Unified Assessment Modals in CurriculumStudio (Data Integrity & Visual Editors)', () => {
    let httpMock: HttpTestingController;
    let assessmentApi: AssessmentStudioService;

    beforeEach(() => {
      localStorage.clear();
      TestBed.configureTestingModule({
        imports: [CurriculumStudioComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      httpMock = TestBed.inject(HttpTestingController);
      assessmentApi = TestBed.inject(AssessmentStudioService);
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('should preserve passPercentage, maxAttempts, scheduling validation, and invalidate SWR cache in CurriculumStudio create & edit flows', () => {
      const fixture = TestBed.createComponent(CurriculumStudioComponent);
      const comp = fixture.componentInstance;
      const unit: any = {
        id: '673000000000000000000222',
        titleAr: 'الوحدة الأولى',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        lectures: [{ id: '673000000000000000000333', order: 1, titleAr: 'الدرس 1' }],
        assessments: []
      };
      fixture.componentRef.setInput('units', [unit]);
      fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('selectedGrade', 'SEC_3');
      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.detectChanges();
      httpMock.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      assessmentApi.setCachedAssessments('EGYPTIAN', 'SEC_3', 'TERM_1', [{ id: 'stale_1' } as any]);

      comp.openCreateAssessmentModal(unit, '673000000000000000000333');
      comp.onCreateModalFormChange({
        ...comp.createModalFormValue(),
        titleAr: 'كويز مجدول',
        xpReward: 100,
        passPercentage: 80,
        maxAttempts: 2,
        isScheduled: true,
        availableFrom: '2026-12-05T10:00:00.000Z',
        availableUntil: '2026-12-01T10:00:00.000Z'
      });

      comp.saveNewAssessment();
      expect(httpMock.match('/api/v1/admin/assessments').length).toBe(0);
      expect(comp.createErrorMessage()).toBe('يجب أن يلي الإغلاق البدء.');

      comp.onCreateModalFormChange({
        ...comp.createModalFormValue(),
        availableUntil: '2026-12-10T10:00:00.000Z'
      });
      comp.saveNewAssessment();

      const createReq = httpMock.expectOne('/api/v1/admin/assessments');
      expect(createReq.request.body.pass_percentage).toBe(80);
      expect(createReq.request.body.max_attempts).toBe(2);
      expect(createReq.request.body.available_from).toBe('2026-12-05T10:00:00.000Z');
      expect(createReq.request.body.available_until).toBe('2026-12-10T10:00:00.000Z');
      createReq.flush({ success: true, data: { _id: '673000000000000000000444', questions: [] } });

      expect(assessmentApi.getCachedAssessments('EGYPTIAN', 'SEC_3', 'TERM_1')).toBeNull();
      const opened = comp.editorStore.activeAssessment();
      expect(opened?.passPercentage).toBe(80);
      expect(opened?.maxAttempts).toBe(2);
      expect(opened?.isScheduled).toBeTrue();
      expect(opened?.availableFrom).toBe('2026-12-05T10:00:00.000Z');
      expect(opened?.availableUntil).toBe('2026-12-10T10:00:00.000Z');

      fixture.detectChanges();
      expect(comp.visualEditors().length).toBeGreaterThan(0);
      comp.editorModalRef()!.toggleMathKeyboard();
      expect(comp.editorStore.isMathKeyboardOpen()).toBeTrue();
      expect(comp.editorStore.mathKeyboardTarget()).toBe(comp.visualEditors()[0]);
    });
  });

  describe('Section 7 #10: ConfirmDialogService Replaces Native window.alert() in AssessmentAttemptView', () => {
    it('should open ConfirmDialogService with hideCancel=true instead of calling window.alert on assessment start failure', async () => {
      TestBed.configureTestingModule({
        imports: [AssessmentAttemptViewComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap({ id: 'asm_err_403' }),
                queryParamMap: convertToParamMap({})
              }
            }
          }
        ]
      });

      const httpMock = TestBed.inject(HttpTestingController);
      const confirmDialog = TestBed.inject(ConfirmDialogService);
      const router = TestBed.inject(Router);
      const alertSpy = spyOn(window, 'alert');
      const confirmSpy = spyOn(confirmDialog, 'confirm').and.resolveTo(true);
      const navSpy = spyOn(router, 'navigate');

      const fixture = TestBed.createComponent(AssessmentAttemptViewComponent);
      fixture.detectChanges();

      const req = httpMock.expectOne('/api/v1/assessments/asm_err_403/start-and-cache');
      req.flush(
        { error: { code: 'ASSESSMENT_EXPIRED', message: 'انتهى وقت هذا الامتحان' } },
        { status: 403, statusText: 'Forbidden' }
      );

      await Promise.resolve();
      await Promise.resolve();

      expect(alertSpy).not.toHaveBeenCalled();
      expect(confirmSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({
          hideCancel: true,
          message: jasmine.any(String)
        })
      );
      expect(navSpy).toHaveBeenCalledWith(['/student']);
    });
  });

  describe('R4 Final Polish: resolveRoleMismatchAction in login-page.util.ts', () => {
    it('should resolve admin_stop, parent_tab, and none actions accurately', () => {
      expect(
        resolveRoleMismatchAction({ roleMismatch: 'true', requiredRole: 'SUPER_ADMIN' }, '/login')
      ).toEqual({ action: 'admin_stop', errorMessage: 'غير مصرح كإدارة.' });

      expect(resolveRoleMismatchAction({ role: 'PARENT' }, '/login')).toEqual({
        action: 'parent_tab'
      });

      expect(resolveRoleMismatchAction({}, '/login')).toEqual({ action: 'none' });
    });
  });

  describe('Assessment Question Reordering (Single-Module & 2-Module Boundaries)', () => {
    let httpMock: HttpTestingController;

    beforeEach(() => {
      localStorage.clear();
      TestBed.configureTestingModule({
        imports: [CurriculumStudioComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('should reorder questions in single-module exam while blocking first-up and last-down', () => {
      const fixture = TestBed.createComponent(CurriculumStudioComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('units', []);
      fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('selectedGrade', 'SEC_3');
      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.detectChanges();
      httpMock.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      const asm: any = {
        id: '673000000000000000000501',
        titleAr: 'كويز ترتيب',
        titleEn: 'Order Quiz',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        durationMinutes: 30,
        passPercentage: 60,
        maxAttempts: 1,
        isMultiModule: false,
        isScheduled: false,
        availableFrom: null,
        availableUntil: null,
        calculatorType: 'NONE',
        referenceSheetUrl: null,
        isPublished: true,
        isPlacementTest: false,
        requiresTeacherReview: false,
        submissionsCount: 0,
        totalPoints: 15,
        questions: [
          { id: 'q1', order: 1, type: 'MCQ', textAr: 'السؤال الأول', options: ['1', '2', '3', '4'], correctOptionIndex: 0, points: 5, moduleIndex: 1 },
          { id: 'q2', order: 2, type: 'MCQ', textAr: 'السؤال الثاني', options: ['1', '2', '3', '4'], correctOptionIndex: 1, points: 5, moduleIndex: 1 },
          { id: 'q3', order: 3, type: 'MCQ', textAr: 'السؤال الثالث', options: ['1', '2', '3', '4'], correctOptionIndex: 2, points: 5, moduleIndex: 1 }
        ]
      };

      comp.editorStore.openEditor(asm, 'QUESTIONS', 'SA', 'AMERICAN_CURRICULUM');
      fixture.detectChanges();

      const qs = () => comp.editorStore.activeAssessment()!.questions;

      // Boundary checks: first cannot move up, last cannot move down
      expect(comp.editorStore.canMoveQuestionUp(qs()[0])).toBeFalse();
      expect(comp.editorStore.canMoveQuestionDown(qs()[0])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionUp(qs()[2])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionDown(qs()[2])).toBeFalse();

      // DOM arrow buttons reflect disabled boundaries
      const upBtns = fixture.nativeElement.querySelectorAll('[data-testid="move-question-up-btn"]') as NodeListOf<HTMLButtonElement>;
      const downBtns = fixture.nativeElement.querySelectorAll('[data-testid="move-question-down-btn"]') as NodeListOf<HTMLButtonElement>;
      expect(upBtns.length).toBe(3);
      expect(upBtns[0].disabled).toBeTrue();
      expect(downBtns[0].disabled).toBeFalse();
      expect(upBtns[2].disabled).toBeFalse();
      expect(downBtns[2].disabled).toBeTrue();

      // Attempt invalid boundary moves (must be no-ops)
      comp.editorStore.moveQuestionUp(qs()[0]);
      comp.editorStore.moveQuestionDown(qs()[2]);
      expect(qs().map((q) => q.id)).toEqual(['q1', 'q2', 'q3']);
      expect(httpMock.match('/api/v1/admin/assessments/673000000000000000000501').length).toBe(0);

      // Valid move down of Q1 -> swaps with Q2 and reindexes order 1..3 + auto-persists PATCH
      comp.editorStore.moveQuestionDown(qs()[0]);
      expect(qs().map((q) => ({ id: q.id, order: q.order }))).toEqual([
        { id: 'q2', order: 1 },
        { id: 'q1', order: 2 },
        { id: 'q3', order: 3 }
      ]);

      const patchReq = httpMock.expectOne('/api/v1/admin/assessments/673000000000000000000501');
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body.questions.map((q: any) => q.question_text)).toEqual([
        'السؤال الثاني',
        'السؤال الأول',
        'السؤال الثالث'
      ]);
      expect(patchReq.request.body.questions.map((q: any) => q.order)).toEqual([1, 2, 3]);
      patchReq.flush({ success: true, data: { questions: [] } });
    });

    it('should strictly enforce 2-module boundaries so Module 1 last cannot move into Module 2 and Module 2 first cannot move into Module 1', () => {
      const fixture = TestBed.createComponent(CurriculumStudioComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('units', []);
      fixture.componentRef.setInput('selectedCurriculum', 'INTERNATIONAL');
      fixture.componentRef.setInput('selectedGrade', 'SAT_1');
      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.detectChanges();
      httpMock.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));

      const asm: any = {
        id: '673000000000000000000502',
        titleAr: 'امتحان موديولين',
        titleEn: '2-Module Exam',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'SAT_1',
        term: 'TERM_1',
        durationMinutes: 70,
        passPercentage: 60,
        maxAttempts: 1,
        isMultiModule: true,
        module1TimeMinutes: 35,
        module2TimeMinutes: 35,
        isScheduled: false,
        availableFrom: null,
        availableUntil: null,
        calculatorType: 'DESMOS',
        referenceSheetUrl: null,
        isPublished: true,
        isPlacementTest: false,
        requiresTeacherReview: false,
        submissionsCount: 0,
        totalPoints: 20,
        questions: [
          { id: 'm1_q1', order: 1, type: 'MCQ', textAr: 'M1-Q1', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, points: 5, moduleIndex: 1 },
          { id: 'm1_q2', order: 2, type: 'MCQ', textAr: 'M1-Q2', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 1, points: 5, moduleIndex: 1 },
          { id: 'm2_q1', order: 3, type: 'MCQ', textAr: 'M2-Q1', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 2, points: 5, moduleIndex: 2 },
          { id: 'm2_q2', order: 4, type: 'MCQ', textAr: 'M2-Q2', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 3, points: 5, moduleIndex: 2 }
        ]
      };

      comp.editorStore.openEditor(asm, 'QUESTIONS', 'SA', 'AMERICAN_CURRICULUM');
      fixture.detectChanges();

      const qs = () => comp.editorStore.activeAssessment()!.questions;

      // Module 1 boundaries
      expect(comp.editorStore.canMoveQuestionUp(qs()[0])).toBeFalse();
      expect(comp.editorStore.canMoveQuestionDown(qs()[0])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionUp(qs()[1])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionDown(qs()[1])).toBeFalse(); // Last in Module 1 CANNOT go down into Module 2

      // Module 2 boundaries
      expect(comp.editorStore.canMoveQuestionUp(qs()[2])).toBeFalse(); // First in Module 2 CANNOT go up into Module 1
      expect(comp.editorStore.canMoveQuestionDown(qs()[2])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionUp(qs()[3])).toBeTrue();
      expect(comp.editorStore.canMoveQuestionDown(qs()[3])).toBeFalse();

      // Attempting cross-module moves must be blocked
      comp.editorStore.moveQuestionDown(qs()[1]);
      comp.editorStore.moveQuestionUp(qs()[2]);
      expect(qs().map((q) => q.id)).toEqual(['m1_q1', 'm1_q2', 'm2_q1', 'm2_q2']);
      expect(httpMock.match('/api/v1/admin/assessments/673000000000000000000502').length).toBe(0);

      // Reordering within Module 2 works cleanly and preserves Module 1 untouched
      comp.editorStore.moveQuestionUp(qs()[3]);
      expect(qs().map((q) => ({ id: q.id, mod: q.moduleIndex, order: q.order }))).toEqual([
        { id: 'm1_q1', mod: 1, order: 1 },
        { id: 'm1_q2', mod: 1, order: 2 },
        { id: 'm2_q2', mod: 2, order: 3 },
        { id: 'm2_q1', mod: 2, order: 4 }
      ]);
      httpMock.expectOne('/api/v1/admin/assessments/673000000000000000000502').flush({ success: true, data: { questions: [] } });
    });
  });
});
