import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoginPageComponent } from './login-page.component';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import {
  savePendingPlacementResult,
  clearPendingPlacementResult
} from '../../../core/utils/pending-placement.util';

describe('LoginPageComponent', () => {
  let component: LoginPageComponent;
  let fixture: ComponentFixture<LoginPageComponent>;

  beforeEach(async () => {
    clearPendingPlacementResult();
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    clearPendingPlacementResult();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with student tab', () => {
    expect(component.activeTab()).toBe('student');
  });

  it('should switch tabs cleanly between student and parent without exposing an admin tab', () => {
    component.setTab('parent');
    expect(component.activeTab()).toBe('parent');
    expect(fixture.nativeElement.textContent).not.toContain('استوديو الإدارة');
  });

  describe('Dynamic custom grades in student direct registration', () => {
    it('should dynamically include custom grades configured in CMS for Gulf curriculum', () => {
      const discoveryService = (component as any).discoveryService;
      discoveryService.curriculaTracks.set([
        {
          code: 'GULF',
          isActive: true,
          grades: [
            {
              code: 'QODORAT',
              titleAr: 'قدرات عامة',
              titleEn: 'General Abilities Test (GAT)',
              shortLabelAr: 'قدرات',
              shortLabelEn: 'GAT',
              stageCode: 'OTHER',
              countryCode: 'SA',
              isCustom: true,
              isActive: true,
              isAvailable: true
            }
          ]
        }
      ]);
      discoveryService.activeGrades.set(['QODORAT', 'SA_GRADE_1', 'SA_GRADE_12']);

      component.onRegCurriculumChange('GULF');
      component.onRegGulfCountryChange('SA');

      const grades = component.regAvailableGrades();
      const qodorat = grades.find(g => g.code === 'QODORAT');
      expect(qodorat).toBeDefined();
      expect(qodorat?.shortLabelAr).toBe('قدرات');
    });

    it('should show ONLY Saudi grades (all 12, active or not) without leaking UAE titles from shared GRADE_x codes', () => {
      const discoveryService = (component as any).discoveryService;
      discoveryService.curriculaTracks.set([
        {
          code: 'GULF',
          isActive: true,
          grades: [
            {
              code: 'GRADE_12',
              titleAr: 'الصف الثاني عشر - الحلقة 3 (الإمارات)',
              titleEn: 'Grade 12 (Cycle 3 — UAE)',
              countryCode: 'SA',
              isCustom: true,
              isActive: true,
              isAvailable: true
            },
            {
              code: 'GRADE_9',
              titleAr: 'الصف التاسع - الحلقة 3 (الإمارات)',
              titleEn: 'Grade 9 (Cycle 3 — UAE)',
              countryCode: 'AE',
              isCustom: true,
              isActive: true,
              isAvailable: true
            },
            {
              code: 'SA_CUSTOM_ONLY',
              titleAr: 'مسار قدرات السعودية',
              titleEn: 'Saudi GAT',
              countryCode: 'SA',
              isCustom: true,
              isActive: false,
              isAvailable: false
            }
          ]
        }
      ]);
      // Only GRADE_12 is active in CMS; student must still see all 12 SA grades
      discoveryService.activeGrades.set(['GRADE_12']);

      component.onRegCurriculumChange('GULF');
      component.onRegGulfCountryChange('SA');

      const saGrades = component.regAvailableGrades();
      expect(saGrades.some(g => g.code === 'GRADE_1')).toBeTrue();
      expect(saGrades.some(g => g.code === 'GRADE_12')).toBeTrue();
      expect(saGrades.some(g => g.code === 'SA_CUSTOM_ONLY')).toBeTrue();
      expect(saGrades.every(g => !g.titleAr.includes('الإمارات'))).toBeTrue();
      expect(saGrades.find(g => g.code === 'GRADE_12')?.titleAr).toContain('السعودية');

      // Switching to Kuwait must NOT leak Saudi custom grade
      component.onRegGulfCountryChange('KW');
      const kwGrades = component.regAvailableGrades();
      expect(kwGrades.some(g => g.code === 'SA_CUSTOM_ONLY')).toBeFalse();
      expect(kwGrades.find(g => g.code === 'GRADE_12')?.titleAr).toContain('الكويت');

      // Switching to UAE must show UAE titles
      component.onRegGulfCountryChange('AE');
      const aeGrades = component.regAvailableGrades();
      expect(aeGrades.find(g => g.code === 'GRADE_12')?.titleAr).toContain('الإمارات');
    });
  });

  describe('Placement Test Return & Attempt Linking Flow', () => {
    it('should display placement login banner, pre-fill signup track, and redirect HA code login straight to placement result', async () => {
      const route = TestBed.inject(ActivatedRoute);
      const router = TestBed.inject(Router);
      const httpMock = TestBed.inject(HttpTestingController);
      const navByUrlSpy = spyOn(router, 'navigateByUrl');

      const qpObj = {
        from: 'placement-test',
        attemptId: '673000000000000000000333',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_2',
        term: 'TERM_2',
        returnUrl: '/placement-test?showResult=true&attemptId=673000000000000000000333'
      };
      (route as any).snapshot = {
        ...route.snapshot,
        queryParams: qpObj,
        queryParamMap: convertToParamMap(qpObj)
      };

      const placementFixture = TestBed.createComponent(LoginPageComponent);
      const placementComp = placementFixture.componentInstance;
      placementFixture.detectChanges();

      expect(placementComp.isFromPlacementTest()).toBeTrue();
      expect(placementComp.regCurriculum()).toBe('EGYPTIAN');
      expect(placementComp.regGradeLevel()).toBe('SEC_2');
      expect(placementComp.regAcademicTerm()).toBe('TERM_2');
      expect(placementFixture.nativeElement.querySelector('[data-testid="placement-login-banner"]')).toBeTruthy();

      placementComp.studentHaCode.set('HA4920');
      await placementComp.submitStudentLogin();

      const loginReq = httpMock.expectOne('/api/v1/auth/student-code-login');
      expect(loginReq.request.body.placementAttemptId).toBe('673000000000000000000333');
      loginReq.flush({
        success: true,
        data: {
          token: 'jwt_ha_token',
          user: { _id: 'u1', full_name: 'Omar', role: 'STUDENT', student_ha_code: 'HA4920' }
        }
      });

      expect(navByUrlSpy).toHaveBeenCalledWith('/placement-test?showResult=true&attemptId=673000000000000000000333');
    });

    it('should redirect Google login straight to placement result when profile is already complete, and preserve returnUrl when incomplete', async () => {
      const route = TestBed.inject(ActivatedRoute);
      const router = TestBed.inject(Router);
      const httpMock = TestBed.inject(HttpTestingController);
      const navByUrlSpy = spyOn(router, 'navigateByUrl');
      const navSpy = spyOn(router, 'navigate');

      const qpObj = {
        from: 'placement-test',
        attemptId: '673000000000000000000444',
        returnUrl: '/placement-test?showResult=true&attemptId=673000000000000000000444'
      };
      (route as any).snapshot = {
        ...route.snapshot,
        queryParams: qpObj,
        queryParamMap: convertToParamMap(qpObj)
      };

      const gFixture = TestBed.createComponent(LoginPageComponent);
      const gComp = gFixture.componentInstance;
      gFixture.detectChanges();

      // Case 1: Completed profile even with signup intent returns straight to placement result
      await gComp.handleVerifiedGoogleToken('ya29.mock_access_token_valid', 'signup');
      const gReq1 = httpMock.expectOne('/api/v1/auth/google-login');
      expect(gReq1.request.body.placementAttemptId).toBe('673000000000000000000444');
      gReq1.flush({
        success: true,
        data: {
          isNewUser: false,
          isProfileCompleted: true,
          token: 'jwt_g_1',
          user: { id: 'u2', fullName: 'Sara', role: 'STUDENT', studentCode: 'HA1002' }
        }
      });
      expect(navByUrlSpy).toHaveBeenCalledWith('/placement-test?showResult=true&attemptId=673000000000000000000444');

      // Case 2: Incomplete profile forwards attemptId and returnUrl to /complete-profile
      await gComp.handleVerifiedGoogleToken('ya29.mock_access_token_new', 'signup');
      const gReq2 = httpMock.expectOne('/api/v1/auth/google-login');
      gReq2.flush({
        success: true,
        data: {
          isNewUser: true,
          isProfileCompleted: false,
          token: 'jwt_g_2',
          user: { id: 'u3', fullName: 'New Student', role: 'STUDENT' }
        }
      });
      expect(navSpy).toHaveBeenCalledWith(
        ['/complete-profile'],
        jasmine.objectContaining({
          queryParams: jasmine.objectContaining({
            attemptId: '673000000000000000000444',
            returnUrl: '/placement-test?showResult=true&attemptId=673000000000000000000444'
          })
        })
      );
    });

    it('should fall back to pending placement result in storage when returnUrl queryParam is absent', async () => {
      const router = TestBed.inject(Router);
      const httpMock = TestBed.inject(HttpTestingController);
      const authService = TestBed.inject(AuthService);
      authService.clearSession('/');
      const navByUrlSpy = spyOn(router, 'navigateByUrl');

      savePendingPlacementResult({
        attemptId: '673000000000000000000555',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1',
        score: 5,
        maxScore: 5,
        percentage: 100,
        passed: true,
        totalQuestions: 5,
        correctAnswersCount: 5
      });

      const fallbackFixture = TestBed.createComponent(LoginPageComponent);
      const fallbackComp = fallbackFixture.componentInstance;
      fallbackFixture.detectChanges();

      fallbackComp.studentHaCode.set('HA5555');
      await fallbackComp.submitStudentLogin();

      const req = httpMock.expectOne('/api/v1/auth/student-code-login');
      expect(req.request.body.placementAttemptId).toBe('673000000000000000000555');
      req.flush({
        success: true,
        data: {
          token: 'jwt_555',
          user: { _id: 'u555', full_name: 'Ali', role: 'STUDENT', student_ha_code: 'HA5555' }
        }
      });

      expect(navByUrlSpy).toHaveBeenCalledWith('/placement-test?showResult=true&attemptId=673000000000000000000555');
    });
  });

  describe('Pending Device Approval Student Scoping', () => {
    it('should include target studentId and studentCode when polling device-status after 423 on HA code login', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      const authService = TestBed.inject(AuthService);

      component.studentHaCode.set('HA1003');
      await component.submitStudentLogin();

      const loginReq = httpMock.expectOne('/api/v1/auth/student-code-login');
      loginReq.flush(
        {
          success: false,
          error: {
            code: 'DEVICE_PENDING_APPROVAL_423',
            message: 'Pending',
            details: {
              studentId: '507f1f77bcf86cd799439103',
              studentCode: 'HA1003'
            }
          }
        },
        { status: 423, statusText: 'Locked' }
      );

      expect(component.isPendingApprovalModalOpen()).toBeTrue();
      expect(authService.pendingDeviceContext()?.studentId).toBe('507f1f77bcf86cd799439103');
      expect(authService.pendingDeviceContext()?.studentCode).toBe('HA1003');

      component.pollDeviceApprovalStatus(true);
      const statusReq = httpMock.expectOne(
        (req) =>
          req.url === '/api/v1/auth/device-status' &&
          req.params.get('studentId') === '507f1f77bcf86cd799439103' &&
          req.params.get('studentCode') === 'HA1003'
      );
      statusReq.flush({
        success: true,
        data: {
          isApproved: false,
          status: 'PENDING'
        }
      });

      expect(component.isCheckingApproval()).toBeFalse();
      expect(authService.isAuthenticated()).toBeFalse();
      component.closePendingApprovalModal();
    });
  });

  describe('Duplicate Submit Guard & Inline Signup Error Visibility', () => {
    it('should ignore repeat calls to submitStudentLogin while already submitting', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      component.studentHaCode.set('HA7777');

      const first = component.submitStudentLogin();
      const second = component.submitStudentLogin();
      await Promise.all([first, second]);

      const reqs = httpMock.match('/api/v1/auth/student-code-login');
      expect(reqs.length).toBe(1);
      reqs[0].flush({ success: false, error: { message: 'Invalid' } }, { status: 401, statusText: 'Unauthorized' });
    });

    it('should render inline error message near signup submit button and guard double submit in signup tab', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      component.setStudentAuthMode('signup');
      component.errorMessage.set('رقم هاتف الطالب مسجل مسبقاً');
      fixture.detectChanges();

      const inlineErr = fixture.nativeElement.querySelector('[data-testid="signup-inline-error"]');
      expect(inlineErr).toBeTruthy();
      expect(inlineErr.textContent).toContain('رقم هاتف الطالب مسجل مسبقاً');

      const signupDebug = fixture.debugElement.query(
        (el) => el.name === 'app-login-student-signup-tab'
      );
      const signupComp = signupDebug.componentInstance;
      signupComp.regFullName.set('ملك علاء شلبي');
      signupComp.regPhone.set('01012345678');
      signupComp.regParentPhone.set('01198765432');
      signupComp.regStudentPin.set('123456');
      signupComp.regConfirmStudentPin.set('123456');
      signupComp.regGovernorate.set('CAIRO');

      const p1 = signupComp.submitDirectRegistration();
      const p2 = signupComp.submitDirectRegistration();
      await Promise.all([p1, p2]);

      const regReqs = httpMock.match('/api/v1/auth/register-student-direct');
      expect(regReqs.length).toBe(1);
      regReqs[0].flush(
        { success: false, error: { code: 'PHONE_ALREADY_REGISTERED_409', message: 'Duplicate' } },
        { status: 409, statusText: 'Conflict' }
      );
      expect(signupComp.isSubmitting()).toBeFalse();
    });
  });
});
