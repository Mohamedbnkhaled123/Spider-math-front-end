import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';

import { LoginStudentSignupTabComponent } from '../auth/login-page/login-student-signup-tab/login-student-signup-tab.component';
import { LoginPageComponent } from '../auth/login-page/login-page.component';
import { AuthService } from '../../core/auth/auth.service';
import { PlacementResultReportComponent } from './placement-exam-runner/placement-result-report/placement-result-report.component';
import { PlacementExamRunnerComponent } from './placement-exam-runner/placement-exam-runner.component';
import { ExamQuestionCardComponent } from '../../shared/components/exam-question-card/exam-question-card.component';
import { ExamTimerBadgeComponent } from '../../shared/components/exam-timer-badge/exam-timer-badge.component';
import { LandingHallOfFameComponent } from './landing-home/landing-hall-of-fame/landing-hall-of-fame.component';
import { LandingTestimonialsComponent } from './landing-home/landing-testimonials/landing-testimonials.component';
import { LandingStudentUnitsComponent } from './landing-home/landing-student-units/landing-student-units.component';
import { LandingSchedulePricingComponent } from './landing-home/landing-schedule-pricing/landing-schedule-pricing.component';
import { DEFAULT_TOP_THREE, DEFAULT_HONOR_LIST } from './landing-home/landing-honor-board.defaults';
import { CurriculumTrackPanelComponent } from '../../shared/components/curriculum-selector-cards/curriculum-track-panel/curriculum-track-panel.component';
import { CurriculumUnitsViewComponent } from '../../shared/components/curriculum-selector-cards/curriculum-units-view/curriculum-units-view.component';
import { CurriculumModalsComponent } from '../../shared/components/curriculum-selector-cards/curriculum-modals/curriculum-modals.component';
import { matchesStageFilter } from '../../shared/components/curriculum-selector-cards/curriculum-grade-resolver.util';
import { CurriculumSilkCanvasEngine } from '../../shared/components/curriculum-selector-cards/curriculum-silk-canvas.engine';
import { ICurriculumUiCard, IGradeLevelAvailability } from '../../shared/components/curriculum-selector-cards/curriculum-selector-cards.models';
import { CANONICAL_CURRICULUM_TREE, GULF_COUNTRIES_DATA } from '../../core/constants/curriculum-tree.constant';
import { clearPendingPlacementResult, getPendingPlacementResult, savePendingPlacementResult } from '../../core/utils/pending-placement.util';

describe('Phase 4 Guest Portal & Auth Extracted Component Contracts', () => {
  describe('LoginStudentSignupTabComponent (R4)', () => {
    let fixture: ComponentFixture<LoginStudentSignupTabComponent>;
    let component: LoginStudentSignupTabComponent;
    let httpMock: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [LoginStudentSignupTabComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      fixture = TestBed.createComponent(LoginStudentSignupTabComponent);
      component = fixture.componentInstance;
      httpMock = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('blocks direct registration and emits errorOccurred when student and parent phones match', async () => {
      const emittedErrors: (string | null)[] = [];
      component.errorOccurred.subscribe((err) => emittedErrors.push(err));

      component.regFullName.set('عمر خالد المنشاوي');
      component.regCountry.set('EG');
      component.regPhone.set('01012345678');
      component.regParentPhone.set('01012345678');

      await component.submitDirectRegistration();

      httpMock.expectNone('/api/v1/auth/register-student-direct');
      expect(emittedErrors.length).toBe(1);
      expect(emittedErrors[0]).toContain('ولي الأمر');
    });

    it('submits valid direct registration with placementAttemptId and maps response via auth-user-mapper', async () => {
      let successPayload: any = null;
      component.registrationSucceeded.subscribe((res) => (successPayload = res));

      fixture.componentRef.setInput('placementAttemptId', '673000000000000000000777');
      component.regFullName.set('سارة محمود علي');
      component.regCountry.set('EG');
      component.regPhone.set('01011112222');
      component.regParentPhone.set('01033334444');
      component.regStudentPin.set('Secret123');
      component.regConfirmStudentPin.set('Secret123');
      component.regCurriculum.set('EGYPTIAN');
      component.regGradeLevel.set('SEC_3');
      component.regAcademicTerm.set('TERM_1');
      component.regGovernorate.set('CAIRO');

      await component.submitDirectRegistration();

      const req = httpMock.expectOne('/api/v1/auth/register-student-direct');
      expect(req.request.body.placementAttemptId).toBe('673000000000000000000777');
      expect(req.request.body.governorate).toBe('CAIRO');
      expect(req.request.body.studentPin).toBe('Secret123');

      req.flush({
        success: true,
        data: {
          studentCode: 'HA9001',
          token: 'jwt_direct_reg',
          user: {
            id: 'usr_9001',
            fullName: 'سارة محمود علي',
            studentCode: 'HA9001',
            email: 'sara@example.com'
          }
        }
      });

      expect(successPayload).toBeTruthy();
      expect(successPayload.token).toBe('jwt_direct_reg');
      expect(successPayload.user.student_ha_code).toBe('HA9001');
      expect(successPayload.user.has_active_subscription).toBeTrue();
      expect(successPayload.user.total_xp).toBe(50);
    });
  });

  describe('PlacementResultReportComponent & PlacementExamRunnerComponent.applyPlacementResult (R3)', () => {
    it('renders score metrics, suppresses celebration below 70%, and emits actions', async () => {
      await TestBed.configureTestingModule({
        imports: [PlacementResultReportComponent],
        providers: [provideRouter([])]
      }).compileComponents();

      const fixture = TestBed.createComponent(PlacementResultReportComponent);
      fixture.componentRef.setInput('studentName', 'Omar');
      fixture.componentRef.setInput('encouragingPhrase', 'Keep going!');
      fixture.componentRef.setInput('result', {
        score: 6,
        maxScore: 10,
        percentage: 60,
        passed: false,
        correctAnswersCount: 3,
        totalQuestions: 5
      });
      fixture.detectChanges();

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.textContent).toContain('60%');
      expect(hostEl.textContent).toContain('6 / 10');
      expect(hostEl.querySelector('[data-testid="placement-encouraging-banner"]')).toBeTruthy();

      let encouragementOpened = 0;
      fixture.componentInstance.openEncouragementRequested.subscribe(() => encouragementOpened++);
      (hostEl.querySelector('[data-testid="placement-encouragement-card-btn"]') as HTMLButtonElement).click();
      expect(encouragementOpened).toBe(1);

      // Update to >= 70%
      fixture.componentRef.setInput('result', {
        score: 9,
        maxScore: 10,
        percentage: 90,
        passed: true,
        correctAnswersCount: 9,
        totalQuestions: 10
      });
      fixture.detectChanges();
      expect(hostEl.querySelector('[data-testid="placement-encouraging-banner"]')).toBeNull();
    });

    it('consolidates placement result restoration in applyPlacementResult and updates timer urgency states', async () => {
      clearPendingPlacementResult();
      await TestBed.configureTestingModule({
        imports: [PlacementExamRunnerComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const fixture = TestBed.createComponent(PlacementExamRunnerComponent);
      const comp = fixture.componentInstance;
      fixture.detectChanges();

      comp.timeRemainingSec.set(400);
      expect(comp.timerUrgencyState()).toBe('CALM');
      comp.timeRemainingSec.set(200);
      expect(comp.timerUrgencyState()).toBe('WARNING');
      comp.timeRemainingSec.set(90);
      expect(comp.timerUrgencyState()).toBe('ORANGE_WARNING');
      comp.timeRemainingSec.set(30);
      expect(comp.timerUrgencyState()).toBe('CRITICAL');
      comp.timeRemainingSec.set(0);
      expect(comp.timerUrgencyState()).toBe('EXPIRED');

      savePendingPlacementResult({
        attemptId: 'att_cleanup',
        curriculum: 'GULF',
        gradeLevel: 'GRADE_12',
        academicTerm: 'TERM_2',
        score: 8,
        maxScore: 10,
        percentage: 80,
        passed: true,
        totalQuestions: 10,
        correctAnswersCount: 8
      });

      comp.applyPlacementResult({
        curriculum: 'GULF',
        gradeLevel: 'GRADE_12',
        academicTerm: 'TERM_2',
        score: 8,
        maxScore: 10,
        percentage: 80,
        passed: true,
        totalQuestions: 10,
        correctAnswersCount: 8
      });

      expect(comp.curriculum()).toBe('GULF');
      expect(comp.gradeLevel()).toBe('GRADE_12');
      expect(comp.term()).toBe('TERM_2');
      expect(comp.studentExamFinished()).toBeTrue();
      expect(comp.isCelebrationOpen()).toBeTrue();
      expect(comp.isEncouragementOpen()).toBeFalse();
      expect(getPendingPlacementResult()).toBeNull();

      // Transitioning from >= 70% to < 70% keeps celebration and encouragement mutually exclusive
      comp.applyPlacementResult({
        score: 4,
        maxScore: 10,
        percentage: 40,
        passed: false,
        totalQuestions: 10,
        correctAnswersCount: 4
      });
      expect(comp.isCelebrationOpen()).toBeFalse();
      expect(comp.isEncouragementOpen()).toBeTrue();
    });

    it('attaches encapsulated animations on ExamQuestionCardComponent and ExamTimerBadgeComponent', async () => {
      await TestBed.configureTestingModule({
        imports: [ExamQuestionCardComponent, ExamTimerBadgeComponent]
      }).compileComponents();

      const cardFixture = TestBed.createComponent(ExamQuestionCardComponent);
      cardFixture.componentRef.setInput('questionId', 'q_anim_1');
      cardFixture.componentRef.setInput('questionText', '2 + 2 = ?');
      cardFixture.detectChanges();
      const cardContainer = cardFixture.nativeElement.querySelector('.question-container') as HTMLElement;
      expect(getComputedStyle(cardContainer).animationName).toContain('questionSlideIn');

      const timerFixture = TestBed.createComponent(ExamTimerBadgeComponent);
      timerFixture.componentRef.setInput('formattedTime', '00:30');
      timerFixture.componentRef.setInput('urgencyState', 'CRITICAL');
      timerFixture.detectChanges();
      const timerEl = timerFixture.nativeElement.querySelector('[data-testid="exam-timer-display"]') as HTMLElement;
      expect(getComputedStyle(timerEl).animationName).toContain('timerUrgencyPulse');
    });
  });

  describe('Landing Home Extracted Sections (R2)', () => {
    it('LandingHallOfFameComponent renders 3-slot podium and tolerates single-entry podiums', async () => {
      await TestBed.configureTestingModule({
        imports: [LandingHallOfFameComponent],
        providers: [provideRouter([])]
      }).compileComponents();

      const fixture = TestBed.createComponent(LandingHallOfFameComponent);
      fixture.componentRef.setInput('topThree', DEFAULT_TOP_THREE);
      fixture.componentRef.setInput('honorsList', DEFAULT_HONOR_LIST);
      fixture.componentRef.setInput('sectionCopy', {
        badge: 'Honor Badge',
        title: 'Honor Title',
        subtitle: 'Honor Sub',
        ctaTitle: 'Join',
        ctaSubtitle: 'Start now',
        ctaButton: 'Go'
      });
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="podium-rank-1"]')).toBeTruthy();
      expect(el.querySelector('[data-testid="podium-rank-2"]')).toBeTruthy();
      expect(el.querySelector('[data-testid="podium-rank-3"]')).toBeTruthy();

      // Edge case: only 1 honoree
      fixture.componentRef.setInput('topThree', [DEFAULT_TOP_THREE[0]]);
      fixture.componentRef.setInput('honorsList', []);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="podium-rank-1"]')).toBeTruthy();
      expect(el.querySelector('[data-testid="podium-rank-2"]')).toBeNull();
    });

    it('LandingTestimonialsComponent validates minimum review length and formats stage labels', async () => {
      await TestBed.configureTestingModule({
        imports: [LandingTestimonialsComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const fixture = TestBed.createComponent(LandingTestimonialsComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('canSubmit', true);
      fixture.componentRef.setInput('isAuthenticated', true);
      fixture.componentRef.setInput('sectionCopy', { badge: 'B', title: 'T', subtitle: 'S' });
      fixture.detectChanges();

      expect(comp.formatStudentStage('EGYPTIAN - SEC_3')).toContain('المنهج المصري');
      expect(comp.formatStudentStage('EGYPTIAN - SEC_3')).toContain('الصف الثالث الثانوي');

      comp.openModal();
      comp.reviewText.set('hi');
      comp.submit();
      expect(comp.submitError()).toBeTruthy();
      expect(comp.isSubmitting()).toBeFalse();
    });

    it('LandingStudentUnitsComponent computes discount pricing via unit-pricing.util and emits unitClicked', async () => {
      await TestBed.configureTestingModule({
        imports: [LandingStudentUnitsComponent],
        providers: [provideRouter([])]
      }).compileComponents();

      const fixture = TestBed.createComponent(LandingStudentUnitsComponent);
      const sampleUnit = {
        _id: 'u_disc_1',
        title_ar: 'وحدة التفاضل',
        price_egp: 150,
        original_price_egp: 200,
        total_lectures_count: 4
      };
      fixture.componentRef.setInput('units', [sampleUnit]);
      fixture.detectChanges();

      expect(fixture.componentInstance.hasUnitDiscount(sampleUnit)).toBeTrue();
      expect(fixture.componentInstance.getUnitDiscountPct(sampleUnit)).toBe(25);
      expect(fixture.componentInstance.getUnitOriginalPrice(sampleUnit)).toBe(200);
      expect(fixture.nativeElement.textContent).toContain('25%');

      let clickCount = 0;
      let clickedUnit: any = null;
      fixture.componentInstance.unitClicked.subscribe((ev) => {
        clickCount++;
        clickedUnit = ev.unit;
      });
      const studyBtn = fixture.nativeElement.querySelector('button[type="button"].bg-brand-primary') as HTMLButtonElement;
      expect(studyBtn).toBeTruthy();
      studyBtn.click();
      expect(clickCount).toBe(1);
      expect(clickedUnit?._id).toBe('u_disc_1');
    });

    it('preserves encapsulated CSS styles across extracted landing child components', async () => {
      await TestBed.configureTestingModule({
        imports: [LandingSchedulePricingComponent, LandingHallOfFameComponent, LandingTestimonialsComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const hofFixture = TestBed.createComponent(LandingHallOfFameComponent);
      hofFixture.componentRef.setInput('topThree', DEFAULT_TOP_THREE);
      hofFixture.componentRef.setInput('sectionCopy', {
        badge: 'B', title: 'T', subtitle: 'S', ctaTitle: 'CT', ctaSubtitle: 'CS', ctaButton: 'CB'
      });
      hofFixture.detectChanges();
      const hofSection = hofFixture.nativeElement.querySelector('#hall-of-fame-section') as HTMLElement;
      expect(getComputedStyle(hofSection).contain).toContain('layout');

      const testFixture = TestBed.createComponent(LandingTestimonialsComponent);
      testFixture.componentRef.setInput('sectionCopy', { badge: 'B', title: 'T', subtitle: 'S' });
      testFixture.detectChanges();
      const testSection = testFixture.nativeElement.querySelector('#testimonials') as HTMLElement;
      expect(getComputedStyle(testSection).contain).toContain('layout');

      const pricingFixture = TestBed.createComponent(LandingSchedulePricingComponent);
      pricingFixture.componentRef.setInput('scheduleCopy', { badge: 'B', title: 'T', subtitle: 'S' });
      pricingFixture.componentRef.setInput('pricingCopy', { badge: 'PB', title: 'PT', subtitle: 'PS' });
      pricingFixture.componentRef.setInput('showPricingPackages', true);
      pricingFixture.detectChanges();
      const tabBtn = pricingFixture.nativeElement.querySelector('.spider-tab-btn') as HTMLElement | null;
      if (tabBtn) {
        expect(getComputedStyle(tabBtn).cursor).toBe('pointer');
      }
      expect(pricingFixture.nativeElement.querySelector('#pricing-packages')).toBeTruthy();
    });
  });

  describe('Curriculum Selector Cards Extracted Modules (R1)', () => {
    it('classifies standard stages and custom OTHER stages accurately without duplicated conditions', () => {
      const makeGrade = (code: string, stageEn: string, isCustom = false): IGradeLevelAvailability => ({
        code,
        titleAr: code,
        titleEn: code,
        shortLabelAr: code,
        shortLabelEn: code,
        stageAr: stageEn,
        stageEn,
        isAvailable: true,
        publishedUnitsCount: 1,
        hasPublishedUnits: true,
        isCustom
      });

      expect(matchesStageFilter(makeGrade('PRI_4', 'Primary'), 'PRIMARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('US_GRADE_1', 'Elementary'), 'PRIMARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('IGCSE_YEAR_1', 'Primary'), 'PRIMARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('US_GRADE_10', 'High School'), 'PRIMARY')).toBeFalse();
      expect(matchesStageFilter(makeGrade('US_GRADE_12', 'High School'), 'PRIMARY')).toBeFalse();
      expect(matchesStageFilter(makeGrade('IGCSE_YEAR_10', 'Upper Secondary'), 'PRIMARY')).toBeFalse();
      expect(matchesStageFilter(makeGrade('IGCSE_YEAR_13', 'Sixth Form'), 'PRIMARY')).toBeFalse();
      expect(matchesStageFilter(makeGrade('US_GRADE_10', 'High School'), 'SECONDARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('IGCSE_YEAR_13', 'Sixth Form'), 'SECONDARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('PREP_2', 'Preparatory'), 'PREPARATORY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('SEC_3', 'Secondary'), 'SECONDARY')).toBeTrue();
      expect(matchesStageFilter(makeGrade('QODORAT', 'Other Grade Levels', true), 'OTHER')).toBeTrue();
      expect(matchesStageFilter(makeGrade('SEC_3', 'Secondary', false), 'OTHER')).toBeFalse();
    });

    it('CurriculumTrackPanelComponent renders unified stage filters including OTHER and emits stageFilterChanged', async () => {
      await TestBed.configureTestingModule({
        imports: [CurriculumTrackPanelComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(CurriculumTrackPanelComponent);
      const gulfNode = CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'GULF')!;
      const mockCard: ICurriculumUiCard = {
        ...gulfNode,
        availableGrades: [],
        isAvailable: true,
        publishedUnitsCount: 0
      };

      fixture.componentRef.setInput('selectedCurriculum', mockCard);
      fixture.componentRef.setInput('selectedCurriculumCode', 'GULF');
      fixture.componentRef.setInput('activeGulfCountry', GULF_COUNTRIES_DATA[0]);
      fixture.componentRef.setInput('hasOtherGrades', true);
      fixture.componentRef.setInput('otherStageLabel', 'قدرات وتحصيلي');
      fixture.detectChanges();

      expect(fixture.componentInstance.stageFilterButtons().some((b) => b.value === 'OTHER')).toBeTrue();
      expect(fixture.nativeElement.textContent).toContain('قدرات وتحصيلي');
    });

    it('CurriculumTrackPanelComponent omits Primary, Preparatory, Secondary and Other stage filters for AMERICAN (SAT/EST/ACT) track', async () => {
      await TestBed.configureTestingModule({
        imports: [CurriculumTrackPanelComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(CurriculumTrackPanelComponent);
      const americanNode = CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'AMERICAN')!;
      const mockCard: ICurriculumUiCard = {
        ...americanNode,
        availableGrades: [],
        isAvailable: true,
        publishedUnitsCount: 0
      };

      fixture.componentRef.setInput('selectedCurriculum', mockCard);
      fixture.componentRef.setInput('selectedCurriculumCode', 'AMERICAN');
      fixture.componentRef.setInput('activeGulfCountry', GULF_COUNTRIES_DATA[0]);
      fixture.componentRef.setInput('hasOtherGrades', true);
      fixture.componentRef.setInput('otherStageLabel', 'Other Stages');
      fixture.detectChanges();

      const buttons = fixture.componentInstance.stageFilterButtons();
      expect(buttons.map((b) => b.value)).toEqual(['ALL']);
      expect(fixture.nativeElement.textContent).not.toContain('Primary');
      expect(fixture.nativeElement.textContent).not.toContain('Preparatory');
      expect(fixture.nativeElement.textContent).not.toContain('Secondary');
      expect(fixture.nativeElement.textContent).not.toContain('Other Stages');
    });

    it('CurriculumUnitsViewComponent & CurriculumModalsComponent render discounted units and WhatsApp link cleanly', async () => {
      await TestBed.configureTestingModule({
        imports: [CurriculumUnitsViewComponent, CurriculumModalsComponent]
      }).compileComponents();

      const unitsFixture = TestBed.createComponent(CurriculumUnitsViewComponent);
      unitsFixture.componentRef.setInput('publishedUnits', [
        { _id: 'u1', title_ar: 'الجبر', price_egp: 120, original_price_egp: 160, lectures_count: 5 }
      ]);
      unitsFixture.detectChanges();
      expect(unitsFixture.componentInstance.getDiscountPercentage({ price_egp: 120, original_price_egp: 160 })).toBe(25);
      expect(unitsFixture.nativeElement.textContent).toContain('120 EGP');

      const modalsFixture = TestBed.createComponent(CurriculumModalsComponent);
      modalsFixture.componentRef.setInput('showLockedContentModal', true);
      modalsFixture.componentRef.setInput('lockedContentTitle', 'وحدة الهندسة');
      modalsFixture.componentRef.setInput('whatsappSubscriptionUrl', 'https://wa.me/201012345678?text=hello');
      modalsFixture.detectChanges();
      const link = (
        modalsFixture.nativeElement.querySelector('a[href^="https://wa.me/"]') ||
        document.body.querySelector('a[href^="https://wa.me/"]')
      ) as HTMLAnchorElement;
      expect(link).toBeTruthy();
      expect(link.href).toContain('201012345678');
      modalsFixture.destroy();
    });

    it('CurriculumSilkCanvasEngine handles destroy() safely even when never attached (SSR safety)', () => {
      const engine = new CurriculumSilkCanvasEngine();
      expect(() => engine.scheduleRender()).not.toThrow();
      expect(() => engine.stop()).not.toThrow();
      expect(() => engine.destroy()).not.toThrow();
    });
  });

  describe('LoginPageComponent 423 Device Approval & Signup Tab Encapsulated Styles (R4)', () => {
    it('opens pending device modal on 423, hydrates session via DeviceApprovalPollerService, and applies shake style in signup tab', async () => {
      localStorage.clear();
      sessionStorage.clear();
      await TestBed.configureTestingModule({
        imports: [LoginPageComponent, LoginStudentSignupTabComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const signupFixture = TestBed.createComponent(LoginStudentSignupTabComponent);
      signupFixture.componentRef.setInput('googleAuthErrorMessage', 'Test error');
      signupFixture.detectChanges();
      const shakeEl = signupFixture.nativeElement.querySelector('.animate-shake') as HTMLElement;
      expect(shakeEl).toBeTruthy();
      expect(getComputedStyle(shakeEl).animationName).toContain('shake');

      const loginFixture = TestBed.createComponent(LoginPageComponent);
      const loginComp = loginFixture.componentInstance;
      const httpMock = TestBed.inject(HttpTestingController);
      const authService = TestBed.inject(AuthService);
      const router = TestBed.inject(Router);
      const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
      loginFixture.detectChanges();

      // Drain ngOnInit public discovery requests
      httpMock.match(() => true).forEach((r) => r.flush({ success: true, data: {} }));

      loginComp.studentHaCode.set('HA5555');
      await loginComp.submitStudentLogin();

      const loginReq = httpMock.expectOne('/api/v1/auth/student-code-login');
      loginReq.flush(
        { error: { code: 'DEVICE_PENDING_APPROVAL_423', details: { studentId: 'stu_55', studentCode: 'HA5555' } } },
        { status: 423, statusText: 'Locked' }
      );

      expect(loginComp.isPendingApprovalModalOpen()).toBeTrue();
      expect(loginComp.pendingStudentCode()).toBe('HA5555');

      // Manual check approves the device and hydrates session
      loginComp.pollDeviceApprovalStatus(true);
      const pollReq = httpMock.expectOne((r) => r.url === '/api/v1/auth/device-status');
      pollReq.flush({
        success: true,
        data: {
          isApproved: true,
          token: 'approved_jwt_55',
          user: { _id: 'stu_55', full_name: 'Student 55', role: 'STUDENT', student_ha_code: 'HA5555' }
        }
      });

      expect(loginComp.isPendingApprovalModalOpen()).toBeFalse();
      expect(authService.isAuthenticated()).toBeTrue();
      expect(authService.currentUser()?.student_ha_code).toBe('HA5555');
      expect(navSpy).toHaveBeenCalledWith('/student');

      loginFixture.destroy();
      localStorage.clear();
      sessionStorage.clear();
    });
  });
});
