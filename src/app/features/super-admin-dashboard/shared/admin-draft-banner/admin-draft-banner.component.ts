import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

export interface AdminDraftBannerSummary {
  draftId: string;
  titleAr?: string;
  curriculum?: string;
  gradeLevel?: string;
  questionsCount?: number;
  updatedAt?: number | string | Date;
}

@Component({
  selector: 'app-admin-draft-banner',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './admin-draft-banner.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDraftBannerComponent {
  readonly langService = inject(LangService);

  readonly draft = input<AdminDraftBannerSummary | null>(null);
  readonly formattedTime = input<string | null>(null);

  readonly restoreRequested = output<string>();
  readonly discardRequested = output<string>();

  readonly displayTime = computed<string>(() => {
    const custom = this.formattedTime();
    if (custom) return custom;
    const raw = this.draft()?.updatedAt;
    if (!raw) return '';
    try {
      const date = raw instanceof Date ? raw : new Date(raw);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleTimeString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  });
}
