import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  formatLocalizedDuration,
  pickLocalizedLabel
} from '../../../../core/utils/bilingual-display.util';
import { LessonLectureItem, UnitAssessmentItem } from '../unit-study-workspace.models';
import {
  formatLessonOrderBadge,
  hasLessonPdfContent,
  hasLessonVideoContent,
  resolveAssessmentsForLecture
} from '../unit-study-workspace.utils';
import {
  AssessmentActionCtaComponent,
  IAssessmentStartRequest
} from '../assessment-action-cta/assessment-action-cta.component';

/**
 * Displays a detailed directory of all lessons and files in the selected unit
 * so students choose which lecture or file to open before entering the player.
 */
@Component({
  selector: 'app-unit-lessons-directory',
  standalone: true,
  imports: [CommonModule, AppIconComponent, AssessmentActionCtaComponent],
  templateUrl: './unit-lessons-directory.component.html',
  styleUrl: './unit-lessons-directory.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class UnitLessonsDirectoryComponent {
  readonly langService = inject(LangService);

  readonly lectures = input<ReadonlyArray<LessonLectureItem>>([]);
  readonly filteredLectures = input<ReadonlyArray<LessonLectureItem>>([]);
  readonly assessments = input<ReadonlyArray<UnitAssessmentItem>>([]);
  readonly isMixedUnit = input<boolean>(false);
  readonly isAssessmentsOnly = input<boolean>(false);
  readonly playlistFilter = input<'ALL' | 'VIDEOS' | 'FILES'>('ALL');
  readonly returnToHome = input<boolean>(false);

  readonly filterChanged = output<'ALL' | 'VIDEOS' | 'FILES'>();
  readonly lectureSelected = output<string>();
  readonly assessmentStartRequested = output<IAssessmentStartRequest>();

  readonly completedCount = computed(() =>
    this.lectures().filter((l) => l.isCompleted).length
  );

  readonly isPdfOnlyDirectory = computed(() => {
    const lecs = this.lectures();
    return lecs.length > 0 && lecs.every((l) => !this.hasVideoContent(l));
  });

  hasVideoContent(lec: LessonLectureItem): boolean {
    return hasLessonVideoContent(lec);
  }

  hasPdfContent(lec: LessonLectureItem): boolean {
    return hasLessonPdfContent(lec);
  }

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }

  formatOrder(order: number): string {
    return formatLessonOrderBadge(order);
  }

  getAssessmentForLecture(assessmentId?: string): UnitAssessmentItem | undefined {
    if (!assessmentId) return undefined;
    return this.assessments().find((a) => a._id === assessmentId);
  }

  getAssessmentsForLecture(lec: LessonLectureItem): UnitAssessmentItem[] {
    return resolveAssessmentsForLecture(lec, this.assessments());
  }

  onSelectLecture(lectureId: string): void {
    this.lectureSelected.emit(lectureId);
  }

  onStartRequested(req: IAssessmentStartRequest): void {
    this.assessmentStartRequested.emit(req);
  }
}
