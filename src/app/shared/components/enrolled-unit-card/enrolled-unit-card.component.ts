import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
  output,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { pickLocalizedLabel } from '../../../core/utils/bilingual-display.util';
import { getUnitMathTheme } from '../../../core/utils/unit-math-art.util';

export interface IEnrolledUnitLectureRow {
  readonly id: string;
  readonly order: number;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly videoDurationSec?: number | null;
  readonly watchPercentage: number;
  readonly isCompleted: boolean;
}

export interface IEnrolledUnitCardData {
  readonly id: string;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly watchPercentage: number;
  readonly completedLectures: number;
  readonly totalLectures: number;
  readonly isExpired?: boolean;
  readonly accessScope?: string | null;
  readonly lectures?: ReadonlyArray<IEnrolledUnitLectureRow>;
}

@Component({
  selector: 'app-enrolled-unit-card',
  standalone: true,
  imports: [CommonModule, RouterModule, AppIconComponent],
  templateUrl: './enrolled-unit-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EnrolledUnitCardComponent {
  readonly langService = inject(LangService);

  readonly unit = input.required<IEnrolledUnitCardData>();
  readonly index = input<number>(0);
  readonly isExpanded = input<boolean>(false);
  readonly isInteractive = input<boolean>(true);
  readonly showMathWatermark = input<boolean>(true);
  readonly isEmpty = input<boolean>(false);
  readonly expiryLabel = input<string>('');

  readonly cardClicked = output<MouseEvent>();
  readonly toggleLectures = output<string>();

  readonly mathTheme = computed(() => getUnitMathTheme(this.unit(), this.index()));
  readonly clampedWatchPercentage = computed(() => {
    const raw = Number(this.unit().watchPercentage ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
  });

  pickTitle(arVal?: string | null, enVal?: string | null, fallback = 'Course Unit'): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, fallback);
  }

  formatDuration(seconds?: number | null): string {
    if (!seconds || seconds <= 0) return '—';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  onCardClick(event: MouseEvent): void {
    if (this.isInteractive()) {
      this.cardClicked.emit(event);
    }
  }

  onToggleLectures(event: MouseEvent): void {
    event.stopPropagation();
    this.toggleLectures.emit(this.unit().id);
  }
}
