import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  input,
  output,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { pickLocalizedLabel } from '../../../core/utils/bilingual-display.util';
import { getUnitMathTheme } from '../../../core/utils/unit-math-art.util';

export interface IEnrolledUnitLectureRow {
  readonly id: string;
  readonly order: number;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly hasVideo?: boolean;
  readonly hasPdf?: boolean;
  readonly pdfPagesCount?: number;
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
  readonly totalQuizzes?: number;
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
  private readonly viewTransition = inject(ViewTransitionService);

  readonly unit = input.required<IEnrolledUnitCardData>();
  readonly index = input<number>(0);
  readonly isExpanded = input<boolean>(false);
  readonly isInteractive = input<boolean>(true);
  readonly showMathWatermark = input<boolean>(true);
  readonly isEmpty = input<boolean>(false);
  readonly expiryLabel = input<string>('');

  readonly cardClicked = output<MouseEvent>();
  readonly toggleLectures = output<string>();

  readonly lecturesPageStep = 5;
  readonly visibleLecturesLimit = signal<number>(this.lecturesPageStep);
  private lastTrackedUnitId = '';

  readonly mathTheme = computed(() => getUnitMathTheme(this.unit(), this.index()));
  readonly clampedWatchPercentage = computed(() => {
    const raw = Number(this.unit().watchPercentage ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
  });
  readonly isPdfOnlyUnit = computed(() => {
    const lecs = this.unit().lectures || [];
    return lecs.length > 0 && lecs.every((l) => this.isFilesOnlyLecture(l));
  });
  readonly isQuizOnlyUnit = computed(() => {
    const u = this.unit();
    const lecCount = Math.max(Number(u.totalLectures) || 0, (u.lectures || []).length);
    return lecCount === 0 && (Number(u.totalQuizzes) || 0) > 0;
  });
  readonly visibleLectures = computed<ReadonlyArray<IEnrolledUnitLectureRow>>(() =>
    (this.unit().lectures || []).slice(0, this.visibleLecturesLimit())
  );
  readonly remainingLecturesCount = computed<number>(() =>
    Math.max(0, (this.unit().lectures || []).length - this.visibleLecturesLimit())
  );
  readonly nextLecturesBatchCount = computed<number>(() =>
    Math.min(this.lecturesPageStep, this.remainingLecturesCount())
  );
  readonly canShowLessLectures = computed<boolean>(() =>
    (this.unit().lectures || []).length > this.lecturesPageStep &&
    this.visibleLecturesLimit() > this.lecturesPageStep
  );

  constructor() {
    effect(() => {
      const expanded = this.isExpanded();
      const unitId = this.unit().id;
      if (!expanded || (this.lastTrackedUnitId && this.lastTrackedUnitId !== unitId)) {
        this.visibleLecturesLimit.set(this.lecturesPageStep);
      }
      this.lastTrackedUnitId = unitId;
    });
  }

  pickTitle(arVal?: string | null, enVal?: string | null, fallback = 'Course Unit'): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, fallback);
  }

  isFilesOnlyLecture(lec: IEnrolledUnitLectureRow): boolean {
    if (lec.hasVideo === true) return false;
    if (lec.hasVideo === false) return true;
    return (!lec.videoDurationSec || lec.videoDurationSec <= 0) && !!lec.hasPdf;
  }

  getFileSubtitle(lec: IEnrolledUnitLectureRow): string {
    const isAr = this.langService.isArabic();
    const pages = Number(lec.pdfPagesCount) || 0;
    if (pages > 1) {
      return isAr ? `${pages} صفحات • PDF` : `${pages} pages • PDF`;
    }
    return isAr ? 'ملف PDF' : 'PDF File';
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

  onShowMoreLectures(event: MouseEvent): void {
    event.stopPropagation();
    this.viewTransition.run(() => {
      this.visibleLecturesLimit.update((c) => c + this.lecturesPageStep);
    });
  }

  onShowLessLectures(event: MouseEvent): void {
    event.stopPropagation();
    this.viewTransition.run(() => {
      this.visibleLecturesLimit.set(this.lecturesPageStep);
    });
  }
}
