import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthPortalApiService } from '../../../../core/auth/auth-portal-api.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { PhoneDialInputComponent } from '../../../../shared/components/phone-dial-input/phone-dial-input.component';
import { AuthService, IUserDto } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { EGYPT_GOVERNORATES } from '../../../../core/constants/governorates.constant';
import { STUDENT_PRESET_AVATARS } from '../../../../core/constants/student-avatars.constant';
import {
  arePhoneNumbersIdentical,
  combinePhoneWithDialCode,
  detectCountryFromPhone,
  stripDialCodeForInput,
  validatePhoneNumber
} from '../../../../core/utils/phone-validator.util';

@Component({
  selector: 'app-student-profile-editor-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, PhoneDialInputComponent],
  templateUrl: './student-profile-editor-modal.component.html',
  styleUrl: './student-profile-editor-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentProfileEditorModalComponent {
  private readonly authPortalApi = inject(AuthPortalApiService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();

  readonly egyptGovernorates = EGYPT_GOVERNORATES;
  readonly presetAvatars = STUDENT_PRESET_AVATARS;

  readonly editFullName = signal<string>('');
  readonly editPhone = signal<string>('');
  readonly editStudentPhoneCountry = signal<string>('EG');
  readonly editParentPhone = signal<string>('');
  readonly editParentPhoneCountry = signal<string>('EG');
  readonly editGovernorate = signal<string>('CAIRO');
  readonly editAvatarUrl = signal<string>('');
  readonly isCustomUploadedAvatar = signal<boolean>(false);
  readonly showParentPhoneLockNotice = signal<boolean>(false);
  readonly isSavingProfile = signal<boolean>(false);
  readonly profileErrorMessage = signal<string | null>(null);
  readonly profileSuccessMessage = signal<string | null>(null);

  private profileRefreshSub: Subscription | null = null;

  readonly isEditEgypt = computed<boolean>(() => this.editStudentPhoneCountry() === 'EG');

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.profileRefreshSub?.unsubscribe();
      this.profileRefreshSub = null;
    });

    effect(() => {
      const open = this.isOpen();
      if (!open) {
        this.profileRefreshSub?.unsubscribe();
        this.profileRefreshSub = null;
        return;
      }

      untracked(() => {
        this.initializeFromCurrentUser();
        this.refreshStudentProfileFromServer();
      });
    });
  }

  initializeFromCurrentUser(): void {
    const user = this.authService.currentUser();
    const rawStudentPhone = user?.phone || '';
    const rawParentPhone = user?.parent_phone || '';
    const fallbackCountry = user?.country || 'EG';
    const stCountry = detectCountryFromPhone(rawStudentPhone, fallbackCountry);
    const prCountry = detectCountryFromPhone(rawParentPhone, fallbackCountry);
    this.editFullName.set(user?.full_name || '');
    this.editStudentPhoneCountry.set(stCountry);
    this.editPhone.set(stripDialCodeForInput(rawStudentPhone, stCountry));
    this.editParentPhoneCountry.set(prCountry);
    this.editParentPhone.set(stripDialCodeForInput(rawParentPhone, prCountry));
    this.editGovernorate.set(user?.governorate || 'CAIRO');
    const av = user?.avatar_url || user?.avatarUrl || this.presetAvatars[0].url;
    this.editAvatarUrl.set(av);
    this.isCustomUploadedAvatar.set(av.startsWith('data:image'));
    this.showParentPhoneLockNotice.set(false);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);
  }

  private refreshStudentProfileFromServer(): void {
    const user = this.authService.currentUser();
    if (!user || user.role !== 'STUDENT') return;

    const initialPhoneSnapshot = this.editPhone();
    const initialNameSnapshot = this.editFullName();

    this.profileRefreshSub?.unsubscribe();
    this.profileRefreshSub = this.authPortalApi.getStudentProfile().subscribe({
      next: (res) => {
        const fresh = res.data?.user;
        if (!fresh || !this.isOpen()) return;

        const freshPhone = fresh.phone || '';
        const freshParentPhone = fresh.parent_phone || fresh.parentPhone || '';
        const freshCountry = fresh.country || user.country || 'EG';
        const freshName = fresh.full_name || fresh.fullName || user.full_name;
        const freshGovernorate = fresh.governorate || user.governorate || 'CAIRO';

        this.authService.updateCurrentUser({
          full_name: freshName,
          phone: freshPhone || undefined,
          parent_phone: freshParentPhone || undefined,
          country: freshCountry,
          governorate: freshGovernorate
        });

        if (this.editPhone() === initialPhoneSnapshot && freshPhone) {
          const stCountry = detectCountryFromPhone(freshPhone, freshCountry);
          this.editStudentPhoneCountry.set(stCountry);
          this.editPhone.set(stripDialCodeForInput(freshPhone, stCountry));
        }

        if (freshParentPhone) {
          const prCountry = detectCountryFromPhone(freshParentPhone, freshCountry);
          this.editParentPhoneCountry.set(prCountry);
          this.editParentPhone.set(stripDialCodeForInput(freshParentPhone, prCountry));
        }

        if (this.editFullName() === initialNameSnapshot && freshName) {
          this.editFullName.set(freshName);
        }
      },
      error: () => {
        // Keep cached values silently if offline or request fails
      }
    });
  }

  closeModal(): void {
    this.showParentPhoneLockNotice.set(false);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);
    this.closed.emit();
  }

  selectAvatar(url: string): void {
    this.editAvatarUrl.set(url);
    this.isCustomUploadedAvatar.set(false);
  }

  onAvatarFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'اختر صورة صالحة' : 'Choose a valid image'
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'الحد الأقصى لحجم الصورة 5 ميجابايت' : 'Maximum image size is 5MB'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 300;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          this.editAvatarUrl.set(compressed);
          this.isCustomUploadedAvatar.set(true);
          this.profileErrorMessage.set(null);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  clearCustomAvatar(): void {
    this.isCustomUploadedAvatar.set(false);
    this.editAvatarUrl.set(this.presetAvatars[0].url);
  }

  onParentPhoneClick(): void {
    this.showParentPhoneLockNotice.set(true);
  }

  saveProfile(): void {
    const name = this.editFullName().trim();
    const rawPhone = this.editPhone().trim();
    const rawParentPhone = this.editParentPhone().trim();
    const stCountry = this.editStudentPhoneCountry();
    const prCountry = this.editParentPhoneCountry();

    if (!name || name.length < 3) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'اكتب الاسم ثلاثياً' : 'Enter your full name'
      );
      return;
    }

    if (rawPhone) {
      const val = validatePhoneNumber(rawPhone, stCountry);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف الطالب: ${val.messageAr}` : `Student phone: ${val.messageEn}`
        );
        return;
      }
    }

    if (rawParentPhone) {
      const val = validatePhoneNumber(rawParentPhone, prCountry);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف ولي الأمر: ${val.messageAr}` : `Parent phone: ${val.messageEn}`
        );
        return;
      }
    }

    const phone = rawPhone ? combinePhoneWithDialCode(rawPhone, stCountry) : '';
    const existingParentPhone = rawParentPhone ? combinePhoneWithDialCode(rawParentPhone, prCountry) : '';

    if (phone && existingParentPhone && arePhoneNumbersIdentical(phone, existingParentPhone, stCountry, prCountry)) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'يجب اختلاف رقم ولي الأمر عن الطالب.' : 'Parent phone must differ from student phone.'
      );
      return;
    }

    const country = stCountry;

    this.isSavingProfile.set(true);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);

    this.authPortalApi.updateStudentProfile({
      fullName: name,
      phone: phone || undefined,
      country,
      governorate: this.isEditEgypt() ? this.editGovernorate() : null,
      avatarUrl: this.editAvatarUrl() || undefined,
      avatar_url: this.editAvatarUrl() || undefined
    }).subscribe({
      next: (res) => {
        this.isSavingProfile.set(false);
        const updated = res.data?.user;
        if (updated) {
          const resolvedAvatar = updated.avatarUrl || updated.avatar_url || this.editAvatarUrl();
          const haCode = (this.authService.currentUser()?.student_ha_code || '').trim().toUpperCase();
          if (resolvedAvatar && haCode && typeof localStorage !== 'undefined') {
            try { localStorage.setItem('spider_avatar_' + haCode, resolvedAvatar); } catch {}
          }
          const patch: Partial<IUserDto> = {
            full_name: updated.fullName || updated.full_name || name,
            phone: updated.phone || phone,
            parent_phone: updated.parentPhone || updated.parent_phone || existingParentPhone,
            country: updated.country || country,
            governorate: updated.governorate || this.editGovernorate(),
            avatar_url: resolvedAvatar,
            avatarUrl: resolvedAvatar
          };
          this.authService.updateCurrentUser(patch);
          this.profileSuccessMessage.set(this.langService.isArabic() ? 'تم الحفظ' : 'Saved');
          setTimeout(() => {
            if (this.isOpen()) {
              this.closeModal();
            }
          }, 1200);
        }
      },
      error: (err) => {
        this.isSavingProfile.set(false);
        this.profileErrorMessage.set(
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic() ? 'تعذر الحفظ. تحقق من البيانات.' : 'Could not save. Please check your details.')
        );
      }
    });
  }
}
