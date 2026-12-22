import {
  Component,
  ChangeDetectionStrategy,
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
 * Renders the unit's selectable playlist sidebar beside the active lecture theater.
 */
@Component({
  selector: 'app-unit-playlist-sidebar',
  standalone: true,
  imports: [CommonModule, AppIconComponent, AssessmentActionCtaComponent],
  templateUrl: './unit-playlist-sidebar.component.html',
  styleUrl: './unit-playlist-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class UnitPlaylistSidebarComponent {
  readonly langService = inject(LangService);

  readonly totalLecturesCount = input<number>(0);
  readonly filteredLectures = input<ReadonlyArray<LessonLectureItem>>([]);
  readonly assessments = input<ReadonlyArray<UnitAssessmentItem>>([]);
  readonly selectedLectureId = input<string>('');
  readonly isMixedUnit = input<boolean>(false);
  readonly isAssessmentsOnly = input<boolean>(false);
  readonly playlistFilter = input<'ALL' | 'VIDEOS' | 'FILES'>('ALL');

  readonly filterChanged = output<'ALL' | 'VIDEOS' | 'FILES'>();
  readonly lectureSelected = output<string>();
  readonly assessmentStartRequested = output<IAssessmentStartRequest>();

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }

  formatOrder(order: number): string {
    return formatLessonOrderBadge(order);
  }

  hasVideoContent(lec: LessonLectureItem): boolean {
    return hasLessonVideoContent(lec);
  }

  hasPdfContent(lec: LessonLectureItem): boolean {
    return hasLessonPdfContent(lec);
  }

  getAssessmentForLecture(assessmentId?: string): UnitAssessmentItem | undefined {
    if (!assessmentId) return undefined;
    return this.assessments().find((a) => a._id === assessmentId);
  }

  getAssessmentsForLecture(lec: LessonLectureItem): UnitAssessmentItem[] {
    return resolveAssessmentsForLecture(lec, this.assessments());
  }

  onStartRequested(req: IAssessmentStartRequest): void {
    this.assessmentStartRequested.emit(req);
  }
}
