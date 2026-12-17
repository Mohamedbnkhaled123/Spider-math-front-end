import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { AuthService, IUserDto } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { EGYPT_GOVERNORATES } from '../../../../core/constants/governorates.constant';
import { STUDENT_PRESET_AVATARS } from '../../../../core/constants/student-avatars.constant';
import {
  arePhoneNumbersIdentical,
  getAvailableCountryGroups,
  getDialCodeByCountry,
  getPhonePlaceholderByCountry,
  validatePhoneNumber
} from '../../../../core/utils/phone-validator.util';

@Component({
  selector: 'app-student-profile-editor-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './student-profile-editor-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentProfileEditorModalComponent {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();

  readonly egyptGovernorates = EGYPT_GOVERNORATES;
  readonly presetAvatars = STUDENT_PRESET_AVATARS;
  readonly countryGroups = getAvailableCountryGroups();

  readonly editFullName = signal<string>('');
  readonly editPhone = signal<string>('');
  readonly editParentPhone = signal<string>('');
  readonly editCountry = signal<string>('EG');
  readonly editGovernorate = signal<string>('CAIRO');
  readonly editAvatarUrl = signal<string>('');
  readonly isCustomUploadedAvatar = signal<boolean>(false);
  readonly showParentPhoneLockNotice = signal<boolean>(false);
  readonly isSavingProfile = signal<boolean>(false);
  readonly profileErrorMessage = signal<string | null>(null);
  readonly profileSuccessMessage = signal<string | null>(null);

  readonly isEditEgypt = computed<boolean>(() => this.editCountry() === 'EG');
  readonly editPhonePlaceholder = computed<string>(() =>
    getPhonePlaceholderByCountry(this.editCountry())
  );
  readonly editDialCode = computed<string>(() =>
    getDialCodeByCountry(this.editCountry())
  );

  initializeFromCurrentUser(): void {
    const user = this.authService.currentUser();
    this.editFullName.set(user?.full_name || '');
    this.editPhone.set(user?.phone || (user as any)?.phone || '');
    this.editParentPhone.set(user?.parent_phone || (user as any)?.parentPhone || '');
    this.editCountry.set(user?.country || 'EG');
    this.editGovernorate.set(user?.governorate || 'CAIRO');
    const av = user?.avatar_url || (user as any)?.avatarUrl || this.presetAvatars[0].url;
    this.editAvatarUrl.set(av);
    this.isCustomUploadedAvatar.set(av.startsWith('data:image'));
    this.showParentPhoneLockNotice.set(false);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);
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
        this.langService.isArabic() ? 'اختر صورة صالحة' : 'Choose a valid image (JPG, PNG, WebP)'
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
    const phone = this.editPhone().trim();
    const parentPhone = this.editParentPhone().trim();
    const country = this.editCountry();

    if (!name || name.length < 3) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'اكتب الاسم ثلاثياً' : 'Enter your full name'
      );
      return;
    }

    if (phone) {
      const val = validatePhoneNumber(phone, country);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف الطالب: ${val.messageAr}` : `Student phone: ${val.messageEn}`
        );
        return;
      }
    }

    if (parentPhone) {
      const val = validatePhoneNumber(parentPhone, country);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف ولي الأمر: ${val.messageAr}` : `Parent phone: ${val.messageEn}`
        );
        return;
      }
    }

    if (phone && parentPhone && arePhoneNumbersIdentical(phone, parentPhone, country)) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'يجب اختلاف رقم ولي الأمر عن الطالب.' : 'Parent phone must differ from student phone.'
      );
      return;
    }

    this.isSavingProfile.set(true);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);

    this.http.patch<{
      success: boolean;
      data: { user: any };
    }>('/api/v1/auth/profile', {
      fullName: name,
      phone: phone || undefined,
      parentPhone: parentPhone || undefined,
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
            parent_phone: updated.parentPhone || updated.parent_phone || parentPhone,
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
