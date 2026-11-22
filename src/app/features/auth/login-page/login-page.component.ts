import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit, OnDestroy, PLATFORM_ID, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService, IUserDto } from '../../../core/auth/auth.service';
import { DeviceFingerprintService } from '../../../core/auth/device-fingerprint.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  AcademicTermCode,
  GULF_COUNTRIES_DATA,
  findGulfCountry,
  INTERNATIONAL_DIVISIONS_DATA,
  findInternationalDivision,
  curriculumHasTerms,
  detectInternationalDivisionForGrade
} from '../../../core/constants/curriculum-tree.constant';
import { EGYPT_GOVERNORATES } from '../../../core/constants/governorates.constant';
import {
  validatePhoneNumber,
  arePhoneNumbersIdentical,
  getPhonePlaceholderByCountry,
  getAvailableCountryGroups,
  CountryGroup
} from '../../../core/utils/phone-validator.util';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { ensureGoogleGsiScriptLoaded, SPIDER_GOOGLE_CLIENT_ID } from '../../../core/auth/google-gsi.util';
import {
  getPendingPlacementResult,
  buildPlacementResultReturnUrl,
  isValidMongoObjectId
} from '../../../core/utils/pending-placement.util';
import { LoginTab } from './login-page.models';

declare const google: any;

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginPageComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(AuthService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly ngZone = inject(NgZone);
  readonly langService = inject(LangService);

  // Active navigation tab
  readonly activeTab = signal<LoginTab>('student');
  readonly studentAuthMode = signal<'login' | 'signup'>('login');
  readonly isFromPlacementTest = signal<boolean>(false);
  readonly placementAttemptId = signal<string | null>(null);
  private hasExplicitPlacementTerm = false;

  // Request & Feedback States
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Pending Device Approval Modal State (تظهر أمام الطالب مباشرة دون وميض أو توجيه)
  readonly isPendingApprovalModalOpen = signal<boolean>(false);
  readonly pendingDeviceUuid = signal<string>('');
  readonly pendingStudentId = signal<string>('');
  readonly pendingStudentCode = signal<string>('');
  readonly isCheckingApproval = signal<boolean>(false);
  private approvalPollTimer: any = null;

  // Real Google OAuth Signals
  readonly isGoogleAuthenticating = signal<boolean>(false);
  readonly googleAuthErrorMessage = signal<string | null>(null);
  readonly unregisteredGoogleEmail = signal<string | null>(null);

  // Student Code Login Models
  readonly studentHaCode = signal<string>('');
  readonly parentPhone = signal<string>('');
  readonly parentStudentCode = signal<string>('');

  // =========================================================================
  // Direct Registration Form Signals (Non-Google Option)
  // =========================================================================
  readonly regFullName = signal<string>('');
  readonly regEmail = signal<string>('');
  readonly regCountry = signal<string>('EG');
  readonly regPhone = signal<string>('');
  readonly regParentPhone = signal<string>('');
  readonly regCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly regGradeLevel = signal<string>('SEC_3');
  readonly regAcademicTerm = signal<AcademicTermCode>('TERM_1');
  readonly regGovernorate = signal<string>('CAIRO');

  // Constants & Computed for Direct Registration
  readonly curriculumTree = CANONICAL_CURRICULUM_TREE;
  readonly egyptGovernorates = EGYPT_GOVERNORATES;

  readonly isRegEgypt = computed<boolean>(() => this.regCountry() === 'EG');

  readonly regCountryGroups = computed<CountryGroup[]>(() =>
    getAvailableCountryGroups(this.regCurriculum())
  );

  readonly regPhonePlaceholder = computed<string>(() =>
    getPhonePlaceholderByCountry(this.regCountry())
  );

  readonly regGulfCountries = GULF_COUNTRIES_DATA;
  readonly regIntlDivisions = INTERNATIONAL_DIVISIONS_DATA;
  readonly regSelectedIntlDivision = signal<'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'>('AMERICAN_CURRICULUM');
  readonly regHasTerms = computed<boolean>(() => curriculumHasTerms(this.regCurriculum()));

  readonly regAvailableGrades = computed(() => {
    const curr = this.regCurriculum();
    const subFilter = curr === 'GULF'
      ? this.regCountry()
      : (curr === 'INTERNATIONAL' ? this.regSelectedIntlDivision() : undefined);
    return this.discoveryService.getAvailableGradesForCurriculum(curr, true, subFilter);
  });

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParams;
    const pending = getPendingPlacementResult();
    const fromPlacement =
      qp['from'] === 'placement-test' ||
      (typeof qp['returnUrl'] === 'string' && qp['returnUrl'].includes('/placement-test')) ||
      Boolean(pending);

    if (fromPlacement) {
      this.isFromPlacementTest.set(true);
      this.placementAttemptId.set(qp['attemptId'] || pending?.attemptId || null);

      const initCurr = (qp['curriculum'] || pending?.curriculum) as CurriculumCode | undefined;
      const initGrade = qp['gradeLevel'] || pending?.gradeLevel;
      const initTerm = (qp['term'] || pending?.academicTerm) as AcademicTermCode | undefined;
      const initCountry = qp['countryCode'] || pending?.countryCode;
      const initDiv = qp['divisionCode'] || pending?.divisionCode;

      if (initCurr) {
        this.regCurriculum.set(initCurr);
        if (initCurr === 'GULF') {
          this.regCountry.set(
            initCountry && ['SA', 'QA', 'AE', 'KW'].includes(initCountry) ? initCountry : 'SA'
          );
        } else if (initCurr === 'INTERNATIONAL') {
          if (initDiv && ['AMERICAN_CURRICULUM', 'BRITISH_CURRICULUM'].includes(initDiv)) {
            this.regSelectedIntlDivision.set(initDiv as 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM');
          } else if (initGrade) {
            this.regSelectedIntlDivision.set(detectInternationalDivisionForGrade(initGrade));
          }
        }
      }
      if (initGrade) {
        this.regGradeLevel.set(initGrade);
      }
      if (initTerm) {
        this.hasExplicitPlacementTerm = true;
        this.regAcademicTerm.set(initTerm);
      }
      if (qp['mode'] === 'signup') {
        this.studentAuthMode.set('signup');
      }
    }

    this.discoveryService.loadActiveGradesAndTracks().subscribe();
    this.discoveryService.getLandingData().subscribe(data => {
      if (data?.activeAcademicTerm && !this.hasExplicitPlacementTerm) {
        this.regAcademicTerm.set(data.activeAcademicTerm);
      }
    });
    if (isPlatformBrowser(this.platformId)) {
      this.ensureGoogleScriptLoaded().catch(() => {});
    }

    if (this.authService.isPendingDeviceApproval()) {
      const pendingCtx = this.authService.pendingDeviceContext();
      this.pendingDeviceUuid.set(pendingCtx?.deviceUuid || this.fingerprintService.getExistingDeviceUuidSync());
      this.pendingStudentId.set(pendingCtx?.studentId || '');
      this.pendingStudentCode.set(pendingCtx?.studentCode || '');
      this.isPendingApprovalModalOpen.set(true);
      this.startApprovalPolling();
    }

    if (qp['roleMismatch'] === 'true' || qp['role']) {
      if (qp['requiredRole']?.includes('SUPER_ADMIN') || qp['role'] === 'ADMIN') {
        if (qp['roleMismatch'] === 'true') {
          this.errorMessage.set('غير مصرح كإدارة.');
        }
        return;
      }
      if (qp['role'] === 'PARENT' || this.router.url.includes('parent')) {
        this.activeTab.set('parent');
        return;
      }
    }

    if (this.authService.isAuthenticated()) {
      if (this.authService.isStudent()) {
        this.navigateStudentAfterAuth();
        return;
      }
      if (this.authService.isParent()) {
        this.router.navigateByUrl('/parent');
        return;
      }
      if (this.authService.isSuperAdmin()) {
        this.router.navigateByUrl('/admin');
        return;
      }
    }

    if (this.router.url.includes('parent')) {
      this.activeTab.set('parent');
    }
  }

  ngOnDestroy(): void {
    if (this.approvalPollTimer) {
      clearInterval(this.approvalPollTimer);
      this.approvalPollTimer = null;
    }
  }

  startApprovalPolling(): void {
    if (this.approvalPollTimer) {
      clearInterval(this.approvalPollTimer);
    }
    this.approvalPollTimer = setInterval(() => {
      this.pollDeviceApprovalStatus(false);
    }, 4000);
  }

  private openPendingApprovalModal(params: {
    deviceUuid: string;
    studentId?: string | null;
    studentCode?: string | null;
  }): void {
    const studentId = params.studentId?.trim() || '';
    const studentCode = params.studentCode?.trim().toUpperCase() || '';

    this.pendingDeviceUuid.set(params.deviceUuid);
    this.pendingStudentId.set(studentId);
    this.pendingStudentCode.set(studentCode);
    this.isPendingApprovalModalOpen.set(true);
    this.authService.setPendingDeviceApproval(true, {
      deviceUuid: params.deviceUuid,
      studentId: studentId || undefined,
      studentCode: studentCode || undefined
    });
    this.startApprovalPolling();
  }

  pollDeviceApprovalStatus(isManual = false): void {
    if (isManual) {
      this.isCheckingApproval.set(true);
    }
    const deviceUuid = this.pendingDeviceUuid() || this.fingerprintService.getExistingDeviceUuidSync();
    const params = this.authService.buildDeviceStatusQueryParams({
      studentId: this.pendingStudentId(),
      studentCode: this.pendingStudentCode()
    });

    this.http.get<{ success: boolean; data: any }>('/api/v1/auth/device-status', {
      headers: { 'X-Device-UUID': deviceUuid },
      params
    }).subscribe({
      next: (res) => {
        if (isManual) {
          this.isCheckingApproval.set(false);
        }
        if (res?.data?.isApproved && res?.data?.token && res?.data?.user) {
          if (this.approvalPollTimer) {
            clearInterval(this.approvalPollTimer);
            this.approvalPollTimer = null;
          }
          this.isPendingApprovalModalOpen.set(false);
          this.pendingStudentId.set('');
          this.pendingStudentCode.set('');
          this.authService.setPendingDeviceApproval(false);
          this.authService.setSession(res.data.token, res.data.user);
          this.navigateStudentAfterAuth();
        }
      },
      error: () => {
        if (isManual) {
          this.isCheckingApproval.set(false);
        }
      }
    });
  }

  closePendingApprovalModal(): void {
    if (this.approvalPollTimer) {
      clearInterval(this.approvalPollTimer);
      this.approvalPollTimer = null;
    }
    this.isPendingApprovalModalOpen.set(false);
    this.pendingStudentId.set('');
    this.pendingStudentCode.set('');
    this.authService.setPendingDeviceApproval(false);
  }

  setTab(tab: LoginTab): void {
    this.activeTab.set(tab);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);
  }

  setStudentAuthMode(mode: 'login' | 'signup'): void {
    this.studentAuthMode.set(mode);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);
  }

  onRegCurriculumChange(code: CurriculumCode): void {
    this.regCurriculum.set(code);
    if (code === 'GULF' && (!['SA', 'QA', 'AE', 'KW'].includes(this.regCountry()))) {
      this.regCountry.set('SA');
    } else if (code === 'EGYPTIAN' && this.regCountry() !== 'EG') {
      this.regCountry.set('EG');
    }
    const grades = this.regAvailableGrades();
    if (grades.length > 0) {
      this.regGradeLevel.set(grades[0].code);
    } else {
      const subFilter = code === 'GULF'
        ? this.regCountry()
        : (code === 'INTERNATIONAL' ? this.regSelectedIntlDivision() : undefined);
      const fallback = this.discoveryService.getAvailableGradesForCurriculum(code, false, subFilter);
      this.regGradeLevel.set(fallback.length > 0 ? fallback[0].code : '');
    }
  }

  onRegGulfCountryChange(countryCode: string): void {
    this.regCountry.set(countryCode);
    const grades = this.regAvailableGrades();
    if (grades.length > 0) {
      this.regGradeLevel.set(grades[0].code);
    }
  }

  onRegIntlDivisionChange(divCode: 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'): void {
    this.regSelectedIntlDivision.set(divCode);
    const grades = this.regAvailableGrades();
    if (grades.length > 0) {
      this.regGradeLevel.set(grades[0].code);
    }
  }

  onRegCountryChange(countryCode: string): void {
    this.regCountry.set(countryCode);
  }

  // =========================================================================
  // Direct Student Registration (Form-based, Optional Google)
  // =========================================================================
  async submitDirectRegistration(): Promise<void> {
    const name = this.regFullName().trim();
    const stPhone = this.regPhone().trim();
    const prPhone = this.regParentPhone().trim();
    const country = this.regCountry();

    // 1. Full name validation
    if (!name || name.length < 3) {
      this.errorMessage.set('اكتب الاسم ثلاثياً');
      return;
    }

    // 2. Student phone validation
    const stVal = validatePhoneNumber(stPhone, country);
    if (!stVal.isValid) {
      this.errorMessage.set(`هاتف الطالب: ${stVal.messageAr}`);
      return;
    }

    // 3. Parent phone validation
    const prVal = validatePhoneNumber(prPhone, country);
    if (!prVal.isValid) {
      this.errorMessage.set(`هاتف ولي الأمر: ${prVal.messageAr}`);
      return;
    }

    // 4. Strict constraint: Parent phone !== Student phone
    if (arePhoneNumbersIdentical(stPhone, prPhone, country)) {
      this.errorMessage.set(
        'يجب اختلاف رقم ولي الأمر عن الطالب.'
      );
      return;
    }

    // 5. Governorate check for Egypt
    if (this.isRegEgypt() && !this.regGovernorate()) {
      this.errorMessage.set('اختر المحافظة');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();
    const attemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;

    this.http.post<{
      success: boolean;
      data: {
        studentCode: string;
        token: string;
        user: any;
      };
    }>('/api/v1/auth/register-student-direct', {
      fullName: name,
      email: this.regEmail().trim() || undefined,
      phone: stPhone,
      parentPhone: prPhone,
      curriculum: this.regCurriculum(),
      gradeLevel: this.regGradeLevel(),
      academicTerm: this.regAcademicTerm(),
      country,
      governorate: this.isRegEgypt() ? this.regGovernorate() : null,
      ...(isValidMongoObjectId(attemptId) ? { placementAttemptId: attemptId! } : {}),
      deviceUuid: deviceIdentity.deviceUuid,
      deviceType: deviceIdentity.deviceType,
      browserInfo: deviceIdentity.browserInfo
    }).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const data = res.data;
        if (data?.token && data?.user) {
          const userPayload: IUserDto = {
            _id: data.user._id || data.user.id,
            student_ha_code: data.user.student_ha_code || data.user.studentCode,
            full_name: data.user.full_name || data.user.fullName,
            email: data.user.email,
            phone: data.user.phone,
            parent_phone: data.user.parent_phone || data.user.parentPhone,
            country: data.user.country,
            avatar_url: data.user.avatar_url || data.user.avatarUrl,
            avatarUrl: data.user.avatar_url || data.user.avatarUrl,
            role: data.user.role || 'STUDENT',
            curriculum: data.user.curriculum,
            grade_level: data.user.grade_level || data.user.gradeLevel,
            academic_term: data.user.academic_term || data.user.academicTerm,
            governorate: data.user.governorate,
            total_xp: data.user.total_xp ?? data.user.totalXp ?? 50,
            has_active_subscription: true
          };
          this.authService.setSession(data.token, userPayload);
          this.navigateStudentAfterAuth();
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          this.extractErrorMessage(
            err,
            'تعذر التسجيل. تحقق من البيانات.'
          )
        );
      }
    });
  }

  // =========================================================================
  // Authentic Google Identity Services (GIS) OAuth Popup Flow
  // =========================================================================
  private ensureGoogleScriptLoaded(): Promise<boolean> {
    return ensureGoogleGsiScriptLoaded();
  }

  async triggerGoogleOAuth(intent: 'login' | 'signup'): Promise<void> {
    this.errorMessage.set(null);
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);

    const win = window as any;
    if (typeof win.google === 'undefined' || !win.google?.accounts?.oauth2) {
      const isLoaded = await this.ensureGoogleScriptLoaded();
      if (!isLoaded || !win.google?.accounts?.oauth2) {
        this.googleAuthErrorMessage.set(
          'تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة.'
        );
        return;
      }
    }

    try {
      const client = win.google.accounts.oauth2.initTokenClient({
        client_id: SPIDER_GOOGLE_CLIENT_ID,
        scope: 'email profile openid',
        prompt: 'select_account',
        callback: (response: any) => {
          this.ngZone.run(() => {
            if (response?.error) {
              console.error('Google OAuth token client error:', response);
              if (response.error !== 'popup_closed_by_user') {
                if (response.error === 'origin_mismatch' || String(response.error).includes('origin')) {
                  this.googleAuthErrorMessage.set(
                    'تعذر الدخول عبر Google. استخدم كود الطالب.'
                  );
                } else {
                  this.googleAuthErrorMessage.set('تعذر الاتصال بـ Google. أعد المحاولة.');
                }
              }
              return;
            }

            if (response?.access_token) {
              this.handleVerifiedGoogleToken(response.access_token, intent);
            }
          });
        }
      });

      client.requestAccessToken({ prompt: 'select_account' });
    } catch (err: any) {
      console.error('Failed to trigger Google OAuth popup:', err);
      this.googleAuthErrorMessage.set('تعذر فتح Google: ' + (err?.message || ''));
    }
  }

  async handleVerifiedGoogleToken(accessToken: string, intent: 'login' | 'signup'): Promise<void> {
    this.isGoogleAuthenticating.set(true);
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();
    const attemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;

    this.http.post<{
      success: boolean;
      data: {
        isNewUser: boolean;
        isProfileCompleted: boolean;
        isPendingApproval?: boolean;
        token: string;
        user: any;
      };
    }>('/api/v1/auth/google-login', {
      idToken: accessToken,
      deviceUuid: deviceIdentity.deviceUuid,
      deviceType: deviceIdentity.deviceType,
      browserInfo: deviceIdentity.browserInfo,
      ...(isValidMongoObjectId(attemptId) ? { placementAttemptId: attemptId! } : {}),
      intent
    }).subscribe({
      next: (res) => {
        this.isGoogleAuthenticating.set(false);
        const data = res.data;

        if (data.isPendingApproval) {
          this.openPendingApprovalModal({
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: (data as any).studentId,
            studentCode: (data as any).studentCode
          });
          return;
        }

        if (data.token && data.user) {
          const userPayload: IUserDto = {
            _id: data.user.id || data.user._id,
            student_ha_code: data.user.studentCode || data.user.student_code,
            full_name: data.user.fullName || data.user.full_name,
            email: data.user.email,
            phone: data.user.phone,
            parent_phone: data.user.parentPhone || data.user.parent_phone,
            country: data.user.country || 'EG',
            avatar_url: data.user.avatarUrl || data.user.avatar_url,
            avatarUrl: data.user.avatarUrl || data.user.avatar_url,
            role: data.user.role || 'STUDENT',
            curriculum: data.user.curriculum,
            grade_level: data.user.gradeLevel || data.user.grade_level,
            academic_term: data.user.academicTerm || data.user.academic_term,
            governorate: data.user.governorate,
            total_xp: data.user.totalXp ?? 0,
            has_active_subscription: !!data.user.has_active_subscription
          };

          this.authService.setSession(data.token, userPayload);

          // If profile not completed -> Redirect to Complete Profile preserving placement context
          if (!data.isProfileCompleted) {
            const targetReturnUrl = this.resolveStudentPostAuthUrl();
            const activeAttemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;
            this.router.navigate(['/complete-profile'], {
              queryParams: {
                fullName: data.user.fullName || data.user.full_name || '',
                ...(this.isFromPlacementTest() ? { from: 'placement-test' } : {}),
                ...(activeAttemptId ? { attemptId: activeAttemptId } : {}),
                ...(this.isFromPlacementTest()
                  ? {
                      curriculum: this.regCurriculum(),
                      gradeLevel: this.regGradeLevel(),
                      academicTerm: this.regAcademicTerm()
                    }
                  : {}),
                ...(targetReturnUrl !== '/student' ? { returnUrl: targetReturnUrl } : {})
              }
            });
          } else {
            // Already registered & profile completed -> Target (Placement Result or Student Dashboard)
            this.navigateStudentAfterAuth();
          }
        }
      },
      error: (err) => {
        this.isGoogleAuthenticating.set(false);
        if (err.status === 423 || err.error?.errorCode === 'DEVICE_PENDING_APPROVAL_423' || err.error?.error?.code === 'DEVICE_PENDING_APPROVAL_423') {
          const details = err.error?.error?.details;
          this.openPendingApprovalModal({
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: details?.studentId,
            studentCode: details?.studentCode
          });
          return;
        }
        if (err.status === 404 && intent === 'login') {
          this.unregisteredGoogleEmail.set('unregistered');
          this.googleAuthErrorMessage.set(
            'الحساب غير مسجل. أنشئ حساباً.'
          );
        } else {
          this.googleAuthErrorMessage.set(
            this.extractErrorMessage(err, 'خطأ في التحقق من Google. أعد المحاولة.')
          );
        }
      }
    });
  }

  switchToSignUpAndTriggerGoogle(): void {
    this.studentAuthMode.set('signup');
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);
    this.triggerGoogleOAuth('signup');
  }

  // =========================================================================
  // Student HA Code Login
  // =========================================================================
  async submitStudentLogin(): Promise<void> {
    const code = this.studentHaCode().trim().toUpperCase();
    if (!code) {
      this.errorMessage.set('أدخل كود الطالب (HAxxxx)');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();
    const attemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;

    this.http.post<{ success: boolean; data: { token: string; user: any } }>(
      '/api/v1/auth/student-code-login',
      {
        student_ha_code: code,
        ...(isValidMongoObjectId(attemptId) ? { placementAttemptId: attemptId! } : {}),
        deviceUuid: deviceIdentity.deviceUuid
      }
    ).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        if (res?.data?.token && res?.data?.user) {
          const u = res.data.user;
          const rawCode = (u.student_ha_code || u.studentCode || code || '').trim().toUpperCase();
          let savedLocalAvatar: string | null = null;
          if (typeof localStorage !== 'undefined') {
            try { savedLocalAvatar = localStorage.getItem('spider_avatar_' + rawCode); } catch {}
          }
          const resolvedAvatar = u.avatar_url || u.avatarUrl || savedLocalAvatar || undefined;
          if (resolvedAvatar && typeof localStorage !== 'undefined') {
            try { localStorage.setItem('spider_avatar_' + rawCode, resolvedAvatar); } catch {}
          }
          const userPayload: IUserDto = {
            _id: u._id || u.id,
            student_ha_code: u.student_ha_code || u.studentCode,
            full_name: u.full_name || u.fullName,
            email: u.email,
            phone: u.phone,
            parent_phone: u.parent_phone || u.parentPhone,
            country: u.country || 'EG',
            avatar_url: resolvedAvatar,
            avatarUrl: resolvedAvatar,
            role: u.role || 'STUDENT',
            curriculum: u.curriculum,
            grade_level: u.grade_level || u.gradeLevel,
            academic_term: u.academic_term || u.academicTerm,
            governorate: u.governorate,
            total_xp: u.total_xp ?? u.totalXp ?? 0,
            has_active_subscription: !!u.has_active_subscription
          };
          this.authService.setSession(res.data.token, userPayload);
          this.navigateStudentAfterAuth();
        } else {
          this.errorMessage.set('كود الطالب غير صحيح.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.status === 423 || err.error?.errorCode === 'DEVICE_PENDING_APPROVAL_423' || err.error?.error?.code === 'DEVICE_PENDING_APPROVAL_423') {
          const details = err.error?.error?.details;
          this.openPendingApprovalModal({
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: details?.studentId,
            studentCode: details?.studentCode || code
          });
          return;
        }
        this.errorMessage.set(
          this.extractErrorMessage(
            err,
            'كود الطالب غير صحيح.'
          )
        );
      }
    });
  }

  // =========================================================================
  // Parent Login
  // =========================================================================
  async submitParentLogin(): Promise<void> {
    const phone = this.parentPhone().trim();
    const code = this.parentStudentCode().trim().toUpperCase();

    if (!phone || !code) {
      this.errorMessage.set('أدخل الهاتف وكود الطالب.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();

    this.http.post<{ success: boolean; data: any }>(
      '/api/v1/auth/parent-activate-login',
      {
        parentPhone: phone,
        studentCode: code,
        deviceUuid: deviceIdentity.deviceUuid
      }
    ).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        if (res?.data?.token) {
          this.authService.setSession(res.data.token, {
            _id: res.data.parent?.id || 'parent_user',
            full_name: res.data.parent?.fullName || 'ولي أمر الطالب',
            email: 'parent@spidermath.com',
            role: 'PARENT'
          });
          this.router.navigateByUrl('/parent');
        } else {
          this.errorMessage.set('البيانات غير مطابقة.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          this.extractErrorMessage(
            err,
            'البيانات غير مطابقة.'
          )
        );
      }
    });
  }

  switchToGuest(): void {
    this.authService.clearSession('/');
  }

  /**
   * Extracts clean, human-friendly Arabic error messages from HTTP error responses
   * and prevents exposing raw syntax parser tokens or HTML doctype leaks.
   */
  private extractErrorMessage(err: any, fallback: string): string {
    const rawMsg = err?.error?.error?.message || err?.error?.message;
    if (typeof rawMsg === 'string') {
      const lower = rawMsg.toLowerCase();
      // Intercept and sanitize any internal technical leaks (ports, databases, parsers, dev terms)
      if (
        rawMsg.includes('Unexpected token') ||
        rawMsg.includes('DOCTYPE') ||
        rawMsg.includes('JSON') ||
        rawMsg.includes('is not valid') ||
        lower.includes('econnrefused') ||
        lower.includes('gateway') ||
        lower.includes('proxy') ||
        rawMsg.includes('5000') ||
        rawMsg.includes('4200') ||
        rawMsg.includes('الباك إند') ||
        rawMsg.includes('السيرفر الخلفي') ||
        rawMsg.includes('المنفذ') ||
        rawMsg.includes('خادم المنصة')
      ) {
        return 'تعذر الاتصال. أعد المحاولة.';
      }
      return rawMsg;
    }
    if (err?.status === 0) {
      return 'تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة.';
    }
    if (err?.status === 502 || err?.status === 503 || err?.status === 504) {
      return 'تعذر الاتصال. أعد المحاولة.';
    }
    return fallback;
  }

  private resolveStudentPostAuthUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (returnUrl && returnUrl.startsWith('/')) {
      return returnUrl;
    }
    const pending = getPendingPlacementResult();
    if (this.isFromPlacementTest() || pending) {
      const attemptId = this.placementAttemptId() || pending?.attemptId || null;
      return buildPlacementResultReturnUrl(attemptId);
    }
    return '/student';
  }

  private navigateStudentAfterAuth(): void {
    this.router.navigateByUrl(this.resolveStudentPostAuthUrl());
  }
}
