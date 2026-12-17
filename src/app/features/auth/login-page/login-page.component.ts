import {
  Component, ChangeDetectionStrategy, effect, inject, signal, computed, OnInit, OnDestroy, PLATFORM_ID, NgZone
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../core/auth/auth.service';
import { DeviceFingerprintService } from '../../../core/auth/device-fingerprint.service';
import {
  DeviceApprovalPollerService, IDeviceApprovalCheckResult, IDeviceApprovalPollHandle
} from '../../../core/auth/device-approval-poller.service';
import { mapRawAuthUserToDto } from '../../../core/auth/auth-user-mapper.util';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { PhoneDialInputComponent } from '../../../shared/components/phone-dial-input/phone-dial-input.component';
import { combinePhoneWithDialCode } from '../../../core/utils/phone-validator.util';
import { CurriculumCode, AcademicTermCode, curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ensureGoogleGsiScriptLoaded } from '../../../core/auth/google-gsi.util';
import {
  getPendingPlacementResult, isValidMongoObjectId
} from '../../../core/utils/pending-placement.util';
import { LoginTab, StudentAuthMode, IntlDivisionCode } from './login-page.models';
import {
  resolvePlacementLoginInitState, isDevicePendingApprovalError, syncLocalStudentAvatar,
  extractAuthErrorMessage, requestGoogleOAuthAccessToken, buildCompleteProfileQueryParams,
  resolveRoleMismatchAction, validatePinSetupFields, resolveStudentPostAuthUrl
} from './login-page.util';
import {
  LoginStudentSignupTabComponent, IDirectRegistrationSuccess
} from './login-student-signup-tab/login-student-signup-tab.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, LoginStudentSignupTabComponent, PhoneDialInputComponent],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginPageComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(AuthService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly devicePoller = inject(DeviceApprovalPollerService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly ngZone = inject(NgZone);
  readonly langService = inject(LangService);
  private hasInitLoginReload = false;

  readonly activeTab = signal<LoginTab>('student');
  readonly studentAuthMode = signal<StudentAuthMode>('login');
  readonly isFromPlacementTest = signal<boolean>(false);
  readonly placementAttemptId = signal<string | null>(null);
  private hasExplicitPlacementTerm = false;

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly isPendingApprovalModalOpen = signal<boolean>(false);
  readonly pendingDeviceUuid = signal<string>('');
  readonly pendingStudentId = signal<string>('');
  readonly pendingStudentCode = signal<string>('');
  readonly pendingPollToken = signal<string>('');
  readonly isCheckingApproval = signal<boolean>(false);
  private approvalPollHandle: IDeviceApprovalPollHandle | null = null;

  readonly isGoogleAuthenticating = signal<boolean>(false);
  readonly googleAuthErrorMessage = signal<string | null>(null);
  readonly unregisteredGoogleEmail = signal<string | null>(null);

  readonly studentHaCode = signal<string>('');
  readonly studentPin = signal<string>('');
  readonly studentPinConfirm = signal<string>('');
  readonly studentPhoneForUpgrade = signal<string>('');
  readonly studentUpgradeCountryCode = signal<string>('EG');
  readonly studentRequiresPinSetup = signal<boolean>(false);
  readonly studentRequiresPhoneVerification = signal<boolean>(false);
  readonly showStudentPin = signal<boolean>(false);

  readonly parentPhone = signal<string>('');
  readonly parentCountryCode = signal<string>('EG');
  readonly parentStudentCode = signal<string>('');
  readonly parentPin = signal<string>('');
  readonly parentPinConfirm = signal<string>('');
  readonly parentRequiresPinSetup = signal<boolean>(false);
  readonly showParentPin = signal<boolean>(false);

  // Shared Academic Track State (pre-filled from placement test & synced with Signup Tab)
  readonly regCountry = signal<string>('EG');
  readonly regCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly regGradeLevel = signal<string>('SEC_3');
  readonly regAcademicTerm = signal<AcademicTermCode>('TERM_1');
  readonly regSelectedIntlDivision = signal<IntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly regHasTerms = computed<boolean>(() => curriculumHasTerms(this.regCurriculum()));

  readonly regAvailableGrades = computed(() => {
    const curr = this.regCurriculum();
    const subFilter = curr === 'GULF' ? this.regCountry() : (curr === 'INTERNATIONAL' ? this.regSelectedIntlDivision() : undefined);
    return this.discoveryService.getAvailableGradesForCurriculum(curr, true, subFilter);
  });

  constructor() {
    effect(() => {
      const tab = this.activeTab();
      const mode = this.studentAuthMode();
      if (this.hasInitLoginReload) this.reloadState.saveViewState('login_page_tab', { activeTab: tab, studentAuthMode: mode });
    });
  }

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParams;
    const initState = resolvePlacementLoginInitState(qp, getPendingPlacementResult());
    const savedTab = this.reloadState.readReloadViewState<{ activeTab?: LoginTab; studentAuthMode?: StudentAuthMode }>('login_page_tab');
    if (savedTab?.activeTab) this.activeTab.set(savedTab.activeTab);
    if (savedTab?.studentAuthMode) this.studentAuthMode.set(savedTab.studentAuthMode);
    this.hasInitLoginReload = true;

    if (initState.isFromPlacementTest) {
      this.isFromPlacementTest.set(true);
      this.placementAttemptId.set(initState.attemptId);
      if (initState.curriculum) this.regCurriculum.set(initState.curriculum);
      if (initState.country) this.regCountry.set(initState.country);
      if (initState.intlDivision) this.regSelectedIntlDivision.set(initState.intlDivision);
      if (initState.gradeLevel) this.regGradeLevel.set(initState.gradeLevel);
      if (initState.academicTerm) {
        this.hasExplicitPlacementTerm = true;
        this.regAcademicTerm.set(initState.academicTerm);
      }
      if (initState.forceSignupMode) this.studentAuthMode.set('signup');
    }

    this.discoveryService.loadActiveGradesAndTracks().subscribe();
    this.discoveryService.getLandingData().subscribe((data) => {
      if (data?.activeAcademicTerm && !this.hasExplicitPlacementTerm) {
        this.regAcademicTerm.set(data.activeAcademicTerm);
      }
    });
    if (isPlatformBrowser(this.platformId)) {
      ensureGoogleGsiScriptLoaded().catch(() => {});
    }

    if (this.authService.isPendingDeviceApproval()) {
      const pendingCtx = this.authService.pendingDeviceContext();
      this.pendingDeviceUuid.set(pendingCtx?.deviceUuid || this.fingerprintService.getExistingDeviceUuidSync());
      this.pendingStudentId.set(pendingCtx?.studentId || '');
      this.pendingStudentCode.set(pendingCtx?.studentCode || '');
      this.pendingPollToken.set(pendingCtx?.pollToken || this.authService.getPendingPollToken() || '');
      this.isPendingApprovalModalOpen.set(true);
      this.startApprovalPolling();
    }

    const roleAction = resolveRoleMismatchAction(qp, this.router.url);
    if (roleAction.action === 'admin_stop') {
      if (roleAction.errorMessage) this.errorMessage.set(roleAction.errorMessage);
      return;
    }
    if (roleAction.action === 'parent_tab') {
      this.activeTab.set('parent');
      return;
    }

    if (this.authService.isAuthenticated()) {
      if (this.authService.isStudent()) { this.navigateStudentAfterAuth(); return; }
      if (this.authService.isParent()) { this.router.navigateByUrl('/parent'); return; }
      if (this.authService.isSuperAdmin()) { this.router.navigateByUrl('/admin'); return; }
    }

    if (this.router.url.includes('parent')) this.activeTab.set('parent');
  }

  ngOnDestroy(): void {
    this.stopApprovalPolling();
  }

  startApprovalPolling(): void {
    this.stopApprovalPolling();
    this.approvalPollHandle = this.devicePoller.startPolling({
      intervalMs: 10000,
      context: this.getPendingDeviceContext(),
      onApproved: (result) => this.handleDeviceApproved(result)
    });
  }

  pollDeviceApprovalStatus(isManual = false): void {
    if (isManual) this.isCheckingApproval.set(true);
    this.devicePoller.checkOnce(this.getPendingDeviceContext()).subscribe({
      next: (result) => {
        if (isManual) this.isCheckingApproval.set(false);
        if (result.isApproved && result.token && result.user) {
          this.handleDeviceApproved(result);
        }
      },
      error: () => {
        if (isManual) this.isCheckingApproval.set(false);
      }
    });
  }

  closePendingApprovalModal(): void {
    this.stopApprovalPolling();
    this.isPendingApprovalModalOpen.set(false);
    this.pendingStudentId.set('');
    this.pendingStudentCode.set('');
    this.pendingPollToken.set('');
    this.authService.setPendingDeviceApproval(false);
  }

  onStudentCodeInputChange(value: string): void {
    this.studentHaCode.set(value);
    if (this.studentRequiresPinSetup()) {
      this.studentRequiresPinSetup.set(false);
      this.studentRequiresPhoneVerification.set(false);
      this.studentPinConfirm.set('');
      this.studentPhoneForUpgrade.set('');
    }
  }

  onParentIdentifierInputChange(): void {
    if (this.parentRequiresPinSetup()) {
      this.parentRequiresPinSetup.set(false);
      this.parentPinConfirm.set('');
    }
  }

  setTab(tab: LoginTab): void {
    this.activeTab.set(tab);
    this.clearAuthFeedback();
  }

  setStudentAuthMode(mode: StudentAuthMode): void {
    this.studentAuthMode.set(mode);
    this.clearAuthFeedback();
  }

  onRegCurriculumChange(code: CurriculumCode): void {
    this.regCurriculum.set(code);
    if (code === 'GULF' && !['SA', 'QA', 'AE', 'KW'].includes(this.regCountry())) {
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
    if (grades.length > 0) this.regGradeLevel.set(grades[0].code);
  }

  onRegIntlDivisionChange(divCode: IntlDivisionCode): void {
    this.regSelectedIntlDivision.set(divCode);
    const grades = this.regAvailableGrades();
    if (grades.length > 0) this.regGradeLevel.set(grades[0].code);
  }

  onDirectRegistrationSuccess(event: IDirectRegistrationSuccess): void {
    this.authService.setSession(event.token, event.user);
    this.navigateStudentAfterAuth();
  }

  async triggerGoogleOAuth(intent: StudentAuthMode): Promise<void> {
    this.errorMessage.set(null);
    this.googleAuthErrorMessage.set(null);
    this.unregisteredGoogleEmail.set(null);
    await requestGoogleOAuthAccessToken(
      (token) => this.ngZone.run(() => this.handleVerifiedGoogleToken(token, intent)),
      (msg) => this.ngZone.run(() => this.googleAuthErrorMessage.set(msg))
    );
  }

  async handleVerifiedGoogleToken(accessToken: string, intent: StudentAuthMode): Promise<void> {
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
            studentCode: (data as any).studentCode,
            pollToken: (data as any).pollToken
          });
          return;
        }
        if (data.token && data.user) {
          const userPayload = mapRawAuthUserToDto(data.user, {
            defaultRole: 'STUDENT',
            defaultCountry: 'EG',
            defaultTotalXp: 0
          });
          this.authService.setSession(data.token, userPayload);

          if (!data.isProfileCompleted) {
            this.router.navigate(['/complete-profile'], {
              queryParams: buildCompleteProfileQueryParams({
                fullName: data.user.fullName || data.user.full_name || '',
                isFromPlacementTest: this.isFromPlacementTest(),
                attemptId: this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null,
                curriculum: this.regCurriculum(),
                gradeLevel: this.regGradeLevel(),
                academicTerm: this.regAcademicTerm(),
                targetReturnUrl: this.getPostAuthUrl()
              })
            });
          } else {
            this.navigateStudentAfterAuth();
          }
        }
      },
      error: (err) => {
        this.isGoogleAuthenticating.set(false);
        if (isDevicePendingApprovalError(err)) {
          const details = err.error?.error?.details;
          this.openPendingApprovalModal({
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: details?.studentId,
            studentCode: details?.studentCode,
            pollToken: details?.pollToken
          });
          return;
        }
        if (err.status === 404 && intent === 'login') {
          this.unregisteredGoogleEmail.set('unregistered');
          this.googleAuthErrorMessage.set('الحساب غير مسجل. أنشئ حساباً.');
        } else {
          this.googleAuthErrorMessage.set(extractAuthErrorMessage(err, 'خطأ في التحقق من Google. أعد المحاولة.'));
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

  async submitStudentLogin(): Promise<void> {
    const code = this.studentHaCode().trim().toUpperCase();
    const pin = this.studentPin().trim();
    if (!code) {
      this.errorMessage.set('أدخل كود الطالب (HAxxxx)');
      return;
    }

    if (this.studentRequiresPinSetup()) {
      const validationErr = validatePinSetupFields({
        pin,
        confirmPin: this.studentPinConfirm().trim(),
        labelAr: 'كلمة مرور الطالب',
        requirePhone: this.studentRequiresPhoneVerification(),
        phone: this.studentPhoneForUpgrade()
      });
      if (validationErr) {
        this.errorMessage.set(validationErr);
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();
    const attemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;

    this.http.post<{
      success: boolean;
      data: {
        token?: string;
        user?: any;
        requiresPinSetup?: boolean;
        requiresPhoneVerification?: boolean;
      };
    }>(
      '/api/v1/auth/student-code-login',
      {
        student_ha_code: code,
        ...(pin ? { studentPin: pin } : {}),
        ...(this.studentRequiresPhoneVerification() && this.studentPhoneForUpgrade().trim()
          ? { studentPhone: combinePhoneWithDialCode(this.studentPhoneForUpgrade(), this.studentUpgradeCountryCode()) }
          : {}),
        ...(isValidMongoObjectId(attemptId) ? { placementAttemptId: attemptId! } : {}),
        deviceUuid: deviceIdentity.deviceUuid
      }
    ).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        if (res?.data?.requiresPinSetup) {
          this.studentRequiresPinSetup.set(true);
          this.studentRequiresPhoneVerification.set(Boolean(res.data.requiresPhoneVerification));
          this.studentPin.set('');
          this.studentPinConfirm.set('');
          this.successMessage.set(
            res.data.requiresPhoneVerification
              ? 'حسابك يحتاج لتعيين كلمة مرور جديدة وتأكيد رقم هاتف الطالب المسجل.'
              : 'حسابك يحتاج لتعيين كلمة مرور جديدة (6 أحرف أو أرقام على الأقل) لحمايته.'
          );
          return;
        }
        if (res?.data?.token && res?.data?.user) {
          const u = res.data.user;
          const resolvedAvatar = syncLocalStudentAvatar(
            u.student_ha_code || u.studentCode || code || '',
            u.avatar_url || u.avatarUrl
          );
          const userPayload = mapRawAuthUserToDto(u, {
            defaultRole: 'STUDENT',
            defaultCountry: 'EG',
            defaultTotalXp: 0,
            fallbackAvatarUrl: resolvedAvatar
          });
          this.authService.setSession(res.data.token, userPayload);
          this.navigateStudentAfterAuth();
        } else {
          this.errorMessage.set('كود الطالب أو كلمة المرور غير صحيحة.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (isDevicePendingApprovalError(err)) {
          const details = err.error?.error?.details;
          this.openPendingApprovalModal({
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: details?.studentId,
            studentCode: details?.studentCode || code,
            pollToken: details?.pollToken
          });
          return;
        }
        this.errorMessage.set(extractAuthErrorMessage(err, 'كود الطالب أو كلمة المرور غير صحيحة.'));
      }
    });
  }

  async submitParentLogin(): Promise<void> {
    const phone = this.parentPhone().trim();
    const code = this.parentStudentCode().trim().toUpperCase();
    const pin = this.parentPin().trim();
    if (!phone || !code) {
      this.errorMessage.set('أدخل الهاتف وكود الطالب.');
      return;
    }

    if (this.parentRequiresPinSetup()) {
      const validationErr = validatePinSetupFields({
        pin,
        confirmPin: this.parentPinConfirm().trim(),
        labelAr: 'رمز دخول ولي الأمر'
      });
      if (validationErr) {
        this.errorMessage.set(validationErr);
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();

    this.http.post<{ success: boolean; data: any }>('/api/v1/auth/parent-activate-login', {
      parentPhone: combinePhoneWithDialCode(phone, this.parentCountryCode()),
      studentCode: code,
      ...(pin ? { parentPin: pin } : {}),
      deviceUuid: deviceIdentity.deviceUuid
    }).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        if (res?.data?.requiresPinSetup) {
          this.parentRequiresPinSetup.set(true);
          this.parentPin.set('');
          this.parentPinConfirm.set('');
          this.successMessage.set('تفعيل لأول مرة: يرجى تعيين رمز دخول سري لولي الأمر (6 أحرف أو أرقام على الأقل).');
          return;
        }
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
        this.errorMessage.set(extractAuthErrorMessage(err, 'البيانات غير مطابقة.'));
      }
    });
  }

  switchToGuest(): void {
    this.authService.clearSession('/');
  }

  private openPendingApprovalModal(params: {
    deviceUuid: string;
    studentId?: string | null;
    studentCode?: string | null;
    pollToken?: string | null;
  }): void {
    const studentId = params.studentId?.trim() || '';
    const studentCode = params.studentCode?.trim().toUpperCase() || '';
    const pollToken = params.pollToken?.trim() || '';
    this.pendingDeviceUuid.set(params.deviceUuid);
    this.pendingStudentId.set(studentId);
    this.pendingStudentCode.set(studentCode);
    this.pendingPollToken.set(pollToken);
    this.isPendingApprovalModalOpen.set(true);
    this.authService.setPendingDeviceApproval(true, {
      deviceUuid: params.deviceUuid, ...(studentId ? { studentId } : {}),
      ...(studentCode ? { studentCode } : {}), ...(pollToken ? { pollToken } : {})
    });
    this.startApprovalPolling();
  }

  private handleDeviceApproved(result: IDeviceApprovalCheckResult): void {
    if (!result.token || !result.user) return;
    this.stopApprovalPolling();
    this.isPendingApprovalModalOpen.set(false);
    this.pendingStudentId.set(''); this.pendingStudentCode.set(''); this.pendingPollToken.set('');
    this.authService.setPendingDeviceApproval(false);
    this.authService.setSession(result.token, result.user);
    this.navigateStudentAfterAuth();
  }

  private stopApprovalPolling(): void { this.approvalPollHandle?.stop(); this.approvalPollHandle = null; }

  private getPendingDeviceContext() {
    return {
      deviceUuid: this.pendingDeviceUuid() || this.fingerprintService.getExistingDeviceUuidSync(),
      studentId: this.pendingStudentId() || undefined, studentCode: this.pendingStudentCode() || undefined,
      pollToken: this.pendingPollToken() || this.authService.getPendingPollToken() || undefined
    };
  }

  private clearAuthFeedback(): void {
    this.errorMessage.set(null); this.successMessage.set(null);
    this.googleAuthErrorMessage.set(null); this.unregisteredGoogleEmail.set(null);
    this.studentRequiresPinSetup.set(false); this.studentRequiresPhoneVerification.set(false);
    this.parentRequiresPinSetup.set(false);
  }

  private getPostAuthUrl(): string {
    return resolveStudentPostAuthUrl({
      returnUrl: this.route.snapshot.queryParamMap.get('returnUrl'), isFromPlacementTest: this.isFromPlacementTest(),
      placementAttemptId: this.placementAttemptId(), pendingAttemptId: getPendingPlacementResult()?.attemptId
    });
  }

  private navigateStudentAfterAuth(): void { this.router.navigateByUrl(this.getPostAuthUrl()); }
}
