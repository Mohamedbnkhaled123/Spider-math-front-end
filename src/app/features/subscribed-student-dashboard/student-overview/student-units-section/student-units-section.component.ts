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
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import {
  EnrolledUnitCardComponent,
  IEnrolledUnitCardData
} from '../../../../shared/components/enrolled-unit-card/enrolled-unit-card.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AcademicTermCode } from '../../../../core/constants/curriculum-tree.constant';
import {
  formatLocalizedDuration,
  hasArabicChars as checkArabicChars,
  pickLocalizedLabel
} from '../../../../core/utils/bilingual-display.util';
import {
  getUnitMathTheme,
  isUnitContentEmpty
} from '../../../../core/utils/unit-math-art.util';
import {
  EnrolledUnitSummary,
  StudentDueQuizItem,
  StudentLectureItem
} from '../student-overview.models';

@Component({
  selector: 'app-student-units-section',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, EnrolledUnitCardComponent],
  templateUrl: './student-units-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentUnitsSectionComponent {
  readonly langService = inject(LangService);

  readonly units = input<ReadonlyArray<EnrolledUnitSummary>>([]);
  readonly filteredUnits = input<ReadonlyArray<EnrolledUnitSummary>>([]);
  readonly lectures = input<ReadonlyArray<StudentLectureItem>>([]);
  readonly lectureQuizzes = input<ReadonlyArray<StudentDueQuizItem>>([]);
  readonly isSubmissionsSynced = input<boolean>(false);
  readonly isLoadingUnits = input<boolean>(false);
  readonly hasAcademicTerms = input<boolean>(false);
  readonly selectedTerm = input<AcademicTermCode>('TERM_1');
  readonly expandedUnitId = input<string | null>(null);

  readonly unitClicked = output<{ unit: EnrolledUnitSummary; event?: Event }>();
  readonly toggleLectures = output<string>();
  readonly quizStartRequested = output<StudentDueQuizItem>();

  readonly lecturesFilter = signal<'ALL' | 'WATCHED' | 'UNWATCHED'>('ALL');

  readonly quizzesByLectureId = computed<Map<string, StudentDueQuizItem[]>>(() => {
    const map = new Map<string, StudentDueQuizItem[]>();
    for (const quiz of this.lectureQuizzes()) {
      if (!quiz.lectureId) continue;
      const key = String(quiz.lectureId);
      const list = map.get(key) || [];
      list.push(quiz);
      map.set(key, list);
    }
    return map;
  });

  readonly enrolledUnitCards = computed<Array<{ raw: EnrolledUnitSummary; card: IEnrolledUnitCardData }>>(() =>
    this.units().map((unit) => ({
      raw: unit,
      card: {
        id: unit._id,
        titleAr: unit.titleAr,
        titleEn: unit.titleEn,
        watchPercentage: unit.completionPercentage,
        completedLectures: unit.completedLectures,
        totalLectures: unit.totalLectures,
        isExpired: unit.isExpired,
        accessScope: unit.accessScope,
        lectures: (unit.lectures || []).map((lec) => ({
          id: lec.id,
          order: lec.order,
          titleAr: lec.titleAr,
          titleEn: lec.titleEn,
          hasVideo: lec.hasVideo,
          hasPdf: lec.hasPdf,
          pdfPagesCount: lec.pdfPagesCount,
          videoDurationSec: lec.videoDurationSec,
          watchPercentage: lec.watchProgressPercentage,
          isCompleted: lec.isWatched
        }))
      }
    }))
  );

  readonly filteredLectures = computed(() => {
    const filter = this.lecturesFilter();
    const all = this.lectures();
    if (filter === 'WATCHED') return all.filter((l) => !this.isFilesOnlyLecture(l) && l.isWatched);
    if (filter === 'UNWATCHED') return all.filter((l) => !this.isFilesOnlyLecture(l) && !l.isWatched);
    return all;
  });

  readonly totalLecturesCount = computed(() => this.lectures().length);
  readonly watchedLecturesCount = computed(
    () => this.lectures().filter((l) => !this.isFilesOnlyLecture(l) && l.isWatched).length
  );
  readonly unwatchedLecturesCount = computed(
    () => this.lectures().filter((l) => !this.isFilesOnlyLecture(l) && !l.isWatched).length
  );

  isFilesOnlyLecture(lec: StudentLectureItem): boolean {
    if (lec.hasVideo === true) return false;
    if (lec.hasVideo === false) return true;
    return !lec.videoDurationSec && !!lec.hasPdf;
  }

  getFilesOnlyLabel(lec: StudentLectureItem): string {
    const isAr = this.langService.isArabic();
    const pages = Number(lec.pdfPagesCount) || 0;
    if (pages > 1) {
      return isAr ? `${pages} صفحات • PDF` : `${pages} pages • PDF`;
    }
    return isAr ? 'ملف PDF' : 'PDF File';
  }

  setLecturesFilter(filter: 'ALL' | 'WATCHED' | 'UNWATCHED'): void {
    this.lecturesFilter.set(filter);
  }

  getUnitMathArt(unit: any, idx: number) {
    return getUnitMathTheme(unit, idx);
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  pickBilingual(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }

  formatUnitExpiryLabel(unit: EnrolledUnitSummary): string {
    const isAr = this.langService.isArabic();
    if (unit.isExpired) {
      return isAr ? 'الاشتراك منتهي' : 'Subscription Expired';
    }
    if (unit.subscriptionExpiresAtIso) {
      const formatted = new Date(unit.subscriptionExpiresAtIso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
      return isAr ? `ساري حتى ${formatted}` : `Valid until ${formatted}`;
    }
    if (unit.subscriptionExpiresAt && unit.subscriptionExpiresAt !== 'ساري' && unit.subscriptionExpiresAt !== 'غير مفعل') {
      if (isAr) return `ساري حتى ${unit.subscriptionExpiresAt}`;
      if (!checkArabicChars(unit.subscriptionExpiresAt)) return `Valid until ${unit.subscriptionExpiresAt}`;
    }
    return isAr ? 'اشتراك مفعل' : 'Active Subscription';
  }

  onUnitClick(unit: EnrolledUnitSummary, event?: Event): void {
    this.unitClicked.emit({ unit, event });
  }

  onToggleUnitLectures(unitId: string): void {
    this.toggleLectures.emit(unitId);
  }

  getQuizzesForLecture(lectureId: string): StudentDueQuizItem[] {
    return this.quizzesByLectureId().get(String(lectureId)) || [];
  }

  onStartQuiz(quiz: StudentDueQuizItem): void {
    this.quizStartRequested.emit(quiz);
  }
}
