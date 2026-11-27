import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IHonorBoardEntry } from '@core/models';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { STUDENT_PRESET_AVATARS } from '../../../../core/constants/student-avatars.constant';
import { createEmptyHonoree } from '../cms-honor-board.defaults';

@Component({
  selector: 'app-cms-honoree-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './cms-honoree-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsHonoreeModalComponent {
  readonly langService = inject(LangService);
  readonly studentPresetAvatars = STUDENT_PRESET_AVATARS;

  readonly isOpen = input<boolean>(false);
  readonly isEditing = input<boolean>(false);
  readonly initialHonoree = input<IHonorBoardEntry | null>(null);

  readonly saved = output<IHonorBoardEntry>();
  readonly closed = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly honoreeForm = signal<IHonorBoardEntry>(createEmptyHonoree(1));

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const seed = this.initialHonoree();
      untracked(() => {
        if (open) {
          this.honoreeForm.set(seed ? { ...seed } : createEmptyHonoree(1));
        }
      });
    });
  }

  onAvatarFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (!inputEl.files || inputEl.files.length === 0) return;
    const file = inputEl.files[0];
    if (!file.type.startsWith('image/')) {
      this.toastTriggered.emit({ text: 'اختر صورة (PNG, JPEG, WebP)', type: 'warning' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      this.toastTriggered.emit({ text: 'الحد الأقصى 8MB', type: 'warning' });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 320;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          this.honoreeForm.update((f) => ({ ...f, avatarUrl: compressed }));
          this.toastTriggered.emit({ text: 'تم حفظ الصورة', type: 'success' });
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
    inputEl.value = '';
  }

  removeAvatar(): void {
    this.honoreeForm.update((f) => ({ ...f, avatarUrl: '' }));
  }

  selectPresetAvatar(url: string): void {
    this.honoreeForm.update((f) => ({ ...f, avatarUrl: url }));
  }

  save(): void {
    const item = { ...this.honoreeForm() };
    if (!item.nameAr || !item.nameAr.trim()) {
      this.toastTriggered.emit({ text: 'اكتب اسم الطالب بالعربية', type: 'warning' });
      return;
    }
    item.nameAr = item.nameAr.trim();
    if (item.nameEn) item.nameEn = item.nameEn.trim();
    if (item.systemAr) item.systemAr = item.systemAr.trim();
    if (item.systemEn) item.systemEn = item.systemEn.trim();
    if (item.achievementAr) item.achievementAr = item.achievementAr.trim();
    if (item.achievementEn) item.achievementEn = item.achievementEn.trim();
    if (item.locationAr) item.locationAr = item.locationAr.trim();
    if (item.locationEn) item.locationEn = item.locationEn.trim();
    if (item.badgeAr) item.badgeAr = item.badgeAr.trim();
    if (item.badgeEn) item.badgeEn = item.badgeEn.trim();
    if (item.avatarUrl) item.avatarUrl = item.avatarUrl.trim();
    if (!item.id) item.id = 'honor_' + Date.now();
    item.rank = Number(item.rank) || 1;
    item.xp = Number(item.xp) || 0;
    item.accuracy = Number(item.accuracy) || 100;
    if (item.is_active === undefined) item.is_active = true;

    this.saved.emit(item);
  }
}
