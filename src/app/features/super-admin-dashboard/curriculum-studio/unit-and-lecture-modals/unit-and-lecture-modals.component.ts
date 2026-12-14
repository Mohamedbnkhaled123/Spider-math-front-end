import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';

export type LectureContentTypeMode = 'VIDEO' | 'PDF';

export interface UnitFormValue {
  titleAr: string;
  titleEn: string;
  priceEgp: number;
  originalPriceEgp: number | null;
  discountPercentage: number | null;
  isDiscounted: boolean;
  type: 'STUDY_UNIT';
}

export interface LectureFormValue {
  titleAr: string;
  youtubeUrl: string;
  googleDrivePdfFileId: string;
  isPrintAllowed: boolean;
  durationMinutes?: number;
  isFreeTrial: boolean;
  xpReward: number | null;
}

@Component({
  selector: 'app-unit-and-lecture-modals',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './unit-and-lecture-modals.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UnitAndLectureModalsComponent {
  readonly langService = inject(LangService);

  // Unit Modal
  readonly isUnitModalOpen = input<boolean>(false);
  readonly unitModalMode = input<'create' | 'edit'>('create');
  readonly unitForm = input.required<UnitFormValue>();
  readonly isSavingUnit = input<boolean>(false);
  readonly unitClosed = output<void>();
  readonly unitSaved = output<void>();
  readonly unitDiscountToggled = output<void>();
  readonly unitOriginalPriceChanged = output<any>();
  readonly unitDiscountPctChanged = output<any>();
  readonly unitFinalPriceChanged = output<any>();

  // Lecture Modal
  readonly isLectureModalOpen = input<boolean>(false);
  readonly lectureModalMode = input<'create' | 'edit'>('create');
  readonly lectureForm = input.required<LectureFormValue>();
  readonly isSavingLecture = input<boolean>(false);
  readonly lectureClosed = output<void>();
  readonly lectureSaved = output<void>();
  readonly switchToCreateQuiz = output<void>();

  readonly contentType = signal<LectureContentTypeMode>('VIDEO');

  constructor() {
    effect(() => {
      if (!this.isLectureModalOpen()) return;
      const mode = this.lectureModalMode();
      const form = this.lectureForm();
      if (mode === 'edit' && !form.youtubeUrl?.trim() && form.googleDrivePdfFileId?.trim()) {
        this.contentType.set('PDF');
      } else {
        this.contentType.set('VIDEO');
      }
    });
  }

  selectContentType(next: LectureContentTypeMode): void {
    this.contentType.set(next);
    if (next === 'PDF') {
      this.lectureForm().youtubeUrl = '';
    }
  }

  onSelectQuizOnly(): void {
    this.switchToCreateQuiz.emit();
  }

  isFormDiscountValid(): boolean {
    const f = this.unitForm();
    return !!(f.isDiscounted && f.originalPriceEgp && f.originalPriceEgp > f.priceEgp);
  }
}
