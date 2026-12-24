import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  input,
  output,
  model
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthPortalApiService } from '../../../../core/auth/auth-portal-api.service';
import { IUserDto } from '../../../../core/auth/auth.service';
import { DeviceFingerprintService } from '../../../../core/auth/device-fingerprint.service';
import { mapRawAuthUserToDto } from '../../../../core/auth/auth-user-mapper.util';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../../core/services/public-discovery.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { PhoneDialInputComponent } from '../../../../shared/components/phone-dial-input/phone-dial-input.component';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  AcademicTermCode,
  GULF_COUNTRIES_DATA,
  INTERNATIONAL_DIVISIONS_DATA,
  curriculumHasTerms
} from '../../../../core/constants/curriculum-tree.constant';
import { IGradeItemData } from '../../../../core/services/public-discovery.models';
import { EGYPT_GOVERNORATES } from '../../../../core/constants/governorates.constant';
import {
  validatePhoneNumber,
  arePhoneNumbersIdentical,
  combinePhoneWithDialCode
} from '../../../../core/utils/phone-validator.util';
import {
  getPendingPlacementResult,
  isValidMongoObjectId
} from '../../../../core/utils/pending-placement.util';
import { IntlDivisionCode } from '../login-page.models';
import { extractAuthErrorMessage } from '../login-page.util';

import type { IDirectRegistrationSuccess } from './login-student-signup-tab.models';
export type { IDirectRegistrationSuccess } from './login-student-signup-tab.models';

@Component({
  selector: 'app-login-student-signup-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, PhoneDialInputComponent],
  templateUrl: './login-student-signup-tab.component.html',
  styleUrl: './login-student-signup-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginStudentSignupTabComponent {
  private readonly authPortalApi = inject(AuthPortalApiService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly discoveryService = inject(PublicDiscoveryService, { optional: true });
  readonly langService = inject(LangService);

  // Two-way synced academic track state shared with LoginPageComponent
  readonly regCurriculum = model<CurriculumCode>('EGYPTIAN');
  readonly regCountry = model<string>('EG');
  readonly regSelectedIntlDivision = model<IntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly regGradeLevel = model<string>('SEC_3');
  readonly regAcademicTerm = model<AcademicTermCode>('TERM_1');

  // Parent-provided inputs
  readonly availableGrades = input<IGradeItemData[]>([]);
  readonly placementAttemptId = input<string | null>(null);
  readonly isGoogleAuthenticating = input<boolean>(false);
  readonly googleAuthErrorMessage = input<string | null>(null);
  readonly errorMessage = input<string | null>(null);

  // Outputs back to LoginPageComponent shell
  readonly curriculumChanged = output<CurriculumCode>();
  readonly gulfCountryChanged = output<string>();
  readonly intlDivisionChanged = output<IntlDivisionCode>();
  readonly googleSignupRequested = output<void>();
  readonly switchToLoginRequested = output<void>();
  readonly errorOccurred = output<string | null>();
  readonly registrationSucceeded = output<IDirectRegistrationSuccess>();

  // Local Direct Registration Form Signals
  readonly isSubmitting = signal<boolean>(false);
  readonly regFullName = signal<string>('');
  readonly regEmail = signal<string>('');
  readonly regPhone = signal<string>('');
  readonly regStudentPhoneCountry = signal<string>('EG');
  readonly regParentPhone = signal<string>('');
  readonly regParentPhoneCountry = signal<string>('EG');
  readonly regStudentPin = signal<string>('');
  readonly regConfirmStudentPin = signal<string>('');
  readonly showStudentPin = signal<boolean>(false);
  readonly regGovernorate = signal<string>('CAIRO');

  // Static Reference Data
  readonly curriculumTree = CANONICAL_CURRICULUM_TREE;
  readonly egyptGovernorates = EGYPT_GOVERNORATES;
  readonly regGulfCountries = GULF_COUNTRIES_DATA;
  readonly regIntlDivisions = INTERNATIONAL_DIVISIONS_DATA;

  readonly effectiveRegCountry = computed<string>(() =>
    this.regCurriculum() === 'GULF' ? this.regCountry() : this.regStudentPhoneCountry()
  );
  readonly isRegEgypt = computed<boolean>(() => this.effectiveRegCountry() === 'EG');

  onCurriculumSelect(code: CurriculumCode): void {
    this.curriculumChanged.emit(code);
  }

  onGulfCountrySelect(countryCode: string): void {
    this.gulfCountryChanged.emit(countryCode);
  }

  onIntlDivisionSelect(divCode: IntlDivisionCode): void {
    this.intlDivisionChanged.emit(divCode);
  }

  onStudentPhoneCountryChange(countryCode: string): void {
    this.regStudentPhoneCountry.set(countryCode);
    if (this.regCurriculum() !== 'GULF') {
      this.regCountry.set(countryCode);
    }
  }

  async submitDirectRegistration(): Promise<void> {
    if (this.isSubmitting()) return;
    const name = this.regFullName().trim();
    const stRawPhone = this.regPhone().trim();
    const prRawPhone = this.regParentPhone().trim();
    const stPhoneCountry = this.regStudentPhoneCountry();
    const prPhoneCountry = this.regParentPhoneCountry();
    const studentPin = this.regStudentPin().trim();
    const confirmPin = this.regConfirmStudentPin().trim();
    const country = this.effectiveRegCountry();

    if (!name || name.length < 3) {
      this.errorOccurred.emit('اكتب الاسم ثلاثياً');
      return;
    }

    const stVal = validatePhoneNumber(stRawPhone, stPhoneCountry);
    if (!stVal.isValid) {
      this.errorOccurred.emit(`هاتف الطالب: ${stVal.messageAr}`);
      return;
    }

    const prVal = validatePhoneNumber(prRawPhone, prPhoneCountry);
    if (!prVal.isValid) {
      this.errorOccurred.emit(`هاتف ولي الأمر: ${prVal.messageAr}`);
      return;
    }

    const stPhone = combinePhoneWithDialCode(stRawPhone, stPhoneCountry);
    const prPhone = combinePhoneWithDialCode(prRawPhone, prPhoneCountry);

    if (arePhoneNumbersIdentical(stPhone, prPhone, stPhoneCountry, prPhoneCountry)) {
      this.errorOccurred.emit('يجب اختلاف رقم ولي الأمر عن الطالب.');
      return;
    }

    if (studentPin.length < 6) {
      this.errorOccurred.emit('كلمة مرور الطالب يجب أن لا تقل عن 6 أحرف أو أرقام.');
      return;
    }

    if (studentPin !== confirmPin) {
      this.errorOccurred.emit('تأكيد كلمة مرور الطالب غير متطابق.');
      return;
    }

    if (this.isRegEgypt() && !this.regGovernorate()) {
      this.errorOccurred.emit('اختر المحافظة');
      return;
    }

    this.isSubmitting.set(true);
    this.errorOccurred.emit(null);

    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();
    const attemptId = this.placementAttemptId() || getPendingPlacementResult()?.attemptId || null;

    const hasTerms = curriculumHasTerms(
      this.regCurriculum(),
      this.regGradeLevel(),
      this.discoveryService?.curriculaTracks()
    );
    this.authPortalApi
      .registerStudentDirect({
        fullName: name,
        email: this.regEmail().trim() || undefined,
        phone: stPhone,
        parentPhone: prPhone,
        studentPin,
        curriculum: this.regCurriculum(),
        gradeLevel: this.regGradeLevel(),
        academicTerm: hasTerms ? this.regAcademicTerm() : null,
        country,
        governorate: this.isRegEgypt() ? this.regGovernorate() : null,
        ...(isValidMongoObjectId(attemptId) ? { placementAttemptId: attemptId! } : {}),
        deviceUuid: deviceIdentity.deviceUuid,
        deviceType: deviceIdentity.deviceType,
        browserInfo: deviceIdentity.browserInfo
      })
      .subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          const data = res.data;
          if (data?.token && data?.user) {
            const userPayload = mapRawAuthUserToDto(data.user, {
              defaultRole: 'STUDENT',
              defaultTotalXp: 50,
              forceActiveSubscription: true
            });
            this.registrationSucceeded.emit({ token: data.token, user: userPayload });
          }
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorOccurred.emit(
            extractAuthErrorMessage(err, 'تعذر التسجيل. تحقق من البيانات.')
          );
        }
      });
  }
}
