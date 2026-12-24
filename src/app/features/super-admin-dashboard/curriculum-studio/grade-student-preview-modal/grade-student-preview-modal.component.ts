import {
  Component,
  ChangeDetectionStrategy,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AcademicTermCode, CurriculumCode, IGradeOption } from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  curriculumHasTerms
} from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { pickLocalizedLabel } from '../../../../core/utils/bilingual-display.util';
import { extractYoutubeVideoId } from '../../../../core/utils/youtube-url.util';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { ProtectedYoutubePlayerComponent } from '../../../../shared/components/protected-youtube-player/protected-youtube-player.component';
import { ProtectedPdfCanvasComponent } from '../../../../shared/components/protected-pdf-canvas/protected-pdf-canvas.component';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import { AssessmentItem } from '../../assessment-studio/assessment-studio.models';
import {
  GradePreviewLectureItem,
  GradePreviewQuizItem,
  GradePreviewTab,
  GradePreviewUnitGroup,
  LecturePlayerMode,
  hasLecturePdf,
  hasLectureVideo,
  resolveDefaultPlayerMode
} from './grade-student-preview-modal.models';
import { GradeStudentPreviewService } from './grade-student-preview.service';
import { GradePreviewQuizzesTabComponent } from './grade-preview-quizzes-tab/grade-preview-quizzes-tab.component';

@Component({
  selector: 'app-grade-student-preview-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    ProtectedYoutubePlayerComponent,
    ProtectedPdfCanvasComponent,
    GradePreviewQuizzesTabComponent
  ],
  templateUrl: './grade-student-preview-modal.component.html',
  styleUrl: './grade-student-preview-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GradeStudentPreviewModalComponent implements OnDestroy {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly previewService = inject(GradeStudentPreviewService);
  private readonly viewTransition = inject(ViewTransitionService);

  // Inputs & Outputs
  readonly isOpen = input<boolean>(false);
  readonly initialCurriculum = input<CurriculumCode>('EGYPTIAN');
  readonly initialGrade = input<string>('');
  readonly initialGulfCountry = input<AdminGulfCountryCode>('SA');
  readonly initialIntlDivision = input<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly activeAcademicTerm = input<AcademicTermCode>('TERM_1');

  readonly closed = output<void>();
  readonly assessmentPreviewRequested = output<AssessmentItem>();

  readonly youtubePlayer = viewChild(ProtectedYoutubePlayerComponent);

  // Scope State (Term is strictly sourced from activeAcademicTerm input)
  readonly curriculumCodes: readonly CurriculumCode[] = [
    'EGYPTIAN',
    'GULF',
    'INTERNATIONAL',
    'AMERICAN'
  ];
  readonly previewCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly previewGrade = signal<string>('');
  readonly previewTerm = signal<AcademicTermCode>('TERM_1');
  readonly previewGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly previewIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');

  // View State
  readonly activeTab = signal<GradePreviewTab>('LECTURES');
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly previewUnits = signal<GradePreviewUnitGroup[]>([]);
  readonly previewQuizzes = signal<GradePreviewQuizItem[]>([]);

  // Active Lecture Viewer State
  readonly activeLecture = signal<GradePreviewLectureItem | null>(null);
  readonly playerMode = signal<LecturePlayerMode>('video');
  readonly playbackToken = signal<string>('');
  readonly isLoadingPlayback = signal<boolean>(false);

  // Derived Signals
  readonly currentCurriculumHasTerms = computed<boolean>(() =>
    curriculumHasTerms(this.previewCurriculum(), this.previewGrade(), this.catalog.curriculaTracks())
  );

  readonly gulfCountries = this.catalog.gulfCountries;

  readonly intlDivisions = computed(() =>
    this.catalog.getIntlDivisions(this.catalog.curriculaTracks())
  );

  readonly gradeOptions = computed<IGradeOption[]>(() =>
    this.catalog.resolveGradesForCurriculum(
      this.previewCurriculum(),
      this.previewGulfCountry(),
      this.previewIntlDivision(),
      this.catalog.curriculaTracks()
    )
  );

  readonly displayedGradeOptions = computed<IGradeOption[]>(() => {
    const options = this.gradeOptions();
    const current = this.previewGrade();
    if (!current || options.some((g) => g.code === current)) {
      return options;
    }
    return [...options, { code: current, titleAr: current, titleEn: current, isCustom: true }];
  });

  readonly totalLecturesCount = computed<number>(() =>
    this.previewUnits().reduce((sum, u) => sum + u.lectures.length, 0)
  );

  readonly totalQuizzesCount = computed<number>(() => this.previewQuizzes().length);

  readonly generalQuizzes = computed<GradePreviewQuizItem[]>(() =>
    this.previewQuizzes().filter((q) => !q.unitId && !q.lectureId)
  );

  readonly unitAndLectureQuizzes = computed<GradePreviewQuizItem[]>(() =>
    this.previewQuizzes().filter((q) => Boolean(q.unitId || q.lectureId))
  );

  readonly activeLectureLinkedQuiz = computed<GradePreviewQuizItem | null>(() => {
    const lec = this.activeLecture();
    if (!lec) return null;
    if (lec.linkedAssessmentId) {
      const byId = this.previewQuizzes().find((q) => q.id === lec.linkedAssessmentId);
      if (byId) return byId;
    }
    return this.previewQuizzes().find((q) => q.lectureId === lec.id) || null;
  });

  readonly activeTermLabel = computed<string>(() =>
    this.catalog.getTermLabel(this.previewTerm(), this.previewCurriculum(), this.previewGrade(), this.langService.isArabic())
  );

  private wasOpen = false;
  private userChangedScope = false;
  private lastLoadedTerm: AcademicTermCode | null = null;
  private loadSub: Subscription | null = null;
  private playbackSub: Subscription | null = null;
  private tracksSub: Subscription | null = null;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const activeTerm = this.activeAcademicTerm();
      untracked(() => {
        if (open && !this.wasOpen) {
          this.wasOpen = true;
          this.lastLoadedTerm = activeTerm;
          this.initializeFromInputsAndLoad(activeTerm);
        } else if (open && this.wasOpen && this.lastLoadedTerm !== activeTerm) {
          this.lastLoadedTerm = activeTerm;
          this.previewTerm.set(activeTerm);
          if (curriculumHasTerms(this.previewCurriculum(), this.previewGrade(), this.catalog.curriculaTracks())) {
            this.closeLectureViewer();
            this.loadCurrentGradeContent(activeTerm);
          }
        } else if (!open && this.wasOpen) {
          this.wasOpen = false;
          this.lastLoadedTerm = null;
          this.teardownActiveState();
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.teardownActiveState();
    this.tracksSub?.unsubscribe();
  }

  // =========================================================================
  // Modal & Scope Controls
  // =========================================================================

  closeModal(): void {
    this.teardownActiveState();
    this.closed.emit();
  }

  setActiveTab(tab: GradePreviewTab): void {
    if (this.activeTab() === tab) return;
    this.viewTransition.run(() => {
      this.activeTab.set(tab);
      if (tab === 'QUIZZES') {
        this.resetLectureViewerState();
      }
    });
  }

  onCurriculumChange(curr: CurriculumCode): void {
    this.userChangedScope = true;
    this.previewCurriculum.set(curr);
    const options = this.gradeOptions();
    const nextGrade = this.pickDefaultGrade(options);
    this.previewGrade.set(nextGrade);
    this.closeLectureViewer();
    this.loadCurrentGradeContent(this.previewTerm());
  }

  onGulfCountryChange(country: AdminGulfCountryCode): void {
    this.userChangedScope = true;
    this.previewGulfCountry.set(country);
    const options = this.gradeOptions();
    if (!options.some((g) => g.code === this.previewGrade())) {
      this.previewGrade.set(this.pickDefaultGrade(options));
    }
    this.closeLectureViewer();
    this.loadCurrentGradeContent(this.previewTerm());
  }

  onIntlDivisionChange(div: AdminIntlDivisionCode): void {
    this.userChangedScope = true;
    this.previewIntlDivision.set(div);
    const options = this.gradeOptions();
    if (!options.some((g) => g.code === this.previewGrade())) {
      this.previewGrade.set(this.pickDefaultGrade(options));
    }
    this.closeLectureViewer();
    this.loadCurrentGradeContent(this.previewTerm());
  }

  onGradeChange(grade: string): void {
    this.userChangedScope = true;
    this.previewGrade.set(grade);
    this.closeLectureViewer();
    this.loadCurrentGradeContent(this.previewTerm());
  }

  onTermChange(term: AcademicTermCode): void {
    if (this.previewTerm() === term) return;
    this.userChangedScope = true;
    this.previewTerm.set(term);
    this.closeLectureViewer();
    this.loadCurrentGradeContent(term);
  }

  retryLoad(): void {
    this.loadCurrentGradeContent(this.previewTerm());
  }

  // =========================================================================
  // Lecture & Quiz Preview Interactions
  // =========================================================================

  openLecture(lecture: GradePreviewLectureItem): void {
    this.playbackSub?.unsubscribe();
    this.playbackSub = null;

    const defaultMode = resolveDefaultPlayerMode(lecture);
    const immediateVideoId = hasLectureVideo(lecture) ? (extractYoutubeVideoId(lecture.videoSource) || '') : '';

    this.viewTransition.run(() => {
      this.activeLecture.set(lecture);
      this.playerMode.set(defaultMode);
      this.playbackToken.set(immediateVideoId);
      this.isLoadingPlayback.set(hasLectureVideo(lecture) && !immediateVideoId);
    });

    if (hasLectureVideo(lecture)) {
      this.playbackSub = this.previewService.fetchLecturePlaybackToken(lecture.id).subscribe({
        next: (token) => {
          if (this.activeLecture()?.id !== lecture.id) return;
          this.isLoadingPlayback.set(false);
          const resolvedVideoId = extractYoutubeVideoId(token) || '';
          const currentId = extractYoutubeVideoId(this.playbackToken()) || '';
          if (resolvedVideoId && resolvedVideoId !== currentId) {
            this.playbackToken.set(resolvedVideoId);
          } else if (!currentId && !resolvedVideoId && hasLecturePdf(lecture)) {
            this.playerMode.set('pdf');
          }
        },
        error: () => {
          if (this.activeLecture()?.id !== lecture.id) return;
          this.isLoadingPlayback.set(false);
          if (!this.playbackToken() && hasLecturePdf(lecture)) {
            this.playerMode.set('pdf');
          }
        }
      });
    }
  }

  closeLectureViewer(): void {
    if (!this.activeLecture()) {
      this.resetLectureViewerState();
      return;
    }
    this.viewTransition.run(() => this.resetLectureViewerState());
  }

  private resetLectureViewerState(): void {
    this.playbackSub?.unsubscribe();
    this.playbackSub = null;
    this.activeLecture.set(null);
    this.playbackToken.set('');
    this.isLoadingPlayback.set(false);
  }

  setPlayerMode(mode: LecturePlayerMode): void {
    if (this.playerMode() === mode) return;
    if (mode !== 'video') {
      this.youtubePlayer()?.pauseVideo();
    }
    this.viewTransition.run(() => this.playerMode.set(mode));
  }

  openQuizPreview(quiz: GradePreviewQuizItem): void {
    this.youtubePlayer()?.pauseVideo();
    this.assessmentPreviewRequested.emit(quiz.assessmentItem);
  }

  openLinkedQuizForLecture(lecture: GradePreviewLectureItem, event?: Event): void {
    event?.stopPropagation();
    const quiz =
      (lecture.linkedAssessmentId
        ? this.previewQuizzes().find((q) => q.id === lecture.linkedAssessmentId)
        : null) || this.previewQuizzes().find((q) => q.lectureId === lecture.id);
    if (quiz) {
      this.youtubePlayer()?.pauseVideo();
      this.assessmentPreviewRequested.emit(quiz.assessmentItem);
    }
  }

  hasLinkedQuiz(lecture: GradePreviewLectureItem): boolean {
    if (lecture.linkedAssessmentId) {
      if (this.previewQuizzes().some((q) => q.id === lecture.linkedAssessmentId)) {
        return true;
      }
    }
    return this.previewQuizzes().some((q) => q.lectureId === lecture.id);
  }

  lectureHasVideo(lecture: GradePreviewLectureItem): boolean {
    return hasLectureVideo(lecture);
  }

  lectureHasPdf(lecture: GradePreviewLectureItem): boolean {
    return hasLecturePdf(lecture);
  }

  // =========================================================================
  // Strict Bilingual Label Helpers
  // =========================================================================

  getCurriculumName(code: CurriculumCode): string {
    const isAr = this.langService.isArabic();
    const raw = this.catalog.getCurriculumTrackName(code, this.catalog.curriculaTracks(), isAr);
    const fallbackEn =
      code === 'EGYPTIAN'
        ? 'Egyptian Curriculum'
        : code === 'GULF'
          ? 'Gulf Curricula'
          : code === 'INTERNATIONAL'
            ? 'International Curriculum'
            : 'American Diploma';
    return pickLocalizedLabel(isAr, raw, raw, fallbackEn) || fallbackEn;
  }

  getIntlDivisionLabel(div: { code: AdminIntlDivisionCode; nameAr: string; nameEn: string }): string {
    const fallbackEn =
      div.code === 'BRITISH_CURRICULUM' ? 'British Curriculum' : 'American Curriculum';
    return pickLocalizedLabel(this.langService.isArabic(), div.nameAr, div.nameEn, fallbackEn) || fallbackEn;
  }

  getGradeOptionLabel(grade: IGradeOption): string {
    return pickLocalizedLabel(
      this.langService.isArabic(),
      grade.titleAr,
      grade.titleEn,
      grade.code
    );
  }

  getUnitTitle(unit: Pick<GradePreviewUnitGroup, 'titleAr' | 'titleEn' | 'order'>): string {
    const isAr = this.langService.isArabic();
    const fallback = isAr ? `الوحدة ${unit.order}` : `Unit ${unit.order}`;
    return pickLocalizedLabel(isAr, unit.titleAr, unit.titleEn, fallback) || fallback;
  }

  getLectureTitle(lec: Pick<GradePreviewLectureItem, 'titleAr' | 'titleEn' | 'order'>): string {
    const isAr = this.langService.isArabic();
    const fallback = isAr ? `محاضرة ${lec.order}` : `Lecture ${lec.order}`;
    return pickLocalizedLabel(isAr, lec.titleAr, lec.titleEn, fallback) || fallback;
  }

  getQuizTitle(
    quiz: Pick<GradePreviewQuizItem, 'titleAr' | 'titleEn' | 'assessmentType' | 'isPlacementTest'>
  ): string {
    const isAr = this.langService.isArabic();
    const fallback = this.getQuizTypeLabel(quiz.assessmentType, quiz.isPlacementTest);
    return pickLocalizedLabel(isAr, quiz.titleAr, quiz.titleEn, fallback) || fallback;
  }

  getQuizUnitLabel(quiz: Pick<GradePreviewQuizItem, 'unitTitleAr' | 'unitTitleEn'>): string {
    if (!quiz.unitTitleAr && !quiz.unitTitleEn) return '';
    return pickLocalizedLabel(this.langService.isArabic(), quiz.unitTitleAr, quiz.unitTitleEn, '');
  }

  getQuizLectureLabel(quiz: Pick<GradePreviewQuizItem, 'lectureTitleAr' | 'lectureTitleEn'>): string {
    if (!quiz.lectureTitleAr && !quiz.lectureTitleEn) return '';
    return pickLocalizedLabel(this.langService.isArabic(), quiz.lectureTitleAr, quiz.lectureTitleEn, '');
  }

  getQuizTypeLabel(
    type: GradePreviewQuizItem['assessmentType'],
    isPlacementTest = false,
    isGeneral = false
  ): string {
    const isAr = this.langService.isArabic();
    if (isPlacementTest) return isAr ? 'تحديد مستوى' : 'Placement';
    if (type === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
    if (type === 'COMPREHENSIVE_EXAM') return isAr ? 'امتحان شامل' : 'Exam';
    if (isGeneral) return isAr ? 'كويز عام' : 'General Quiz';
    return isAr ? 'كويز' : 'Quiz';
  }

  formatGeneralQuizzesBannerText(count: number): string {
    if (this.langService.isArabic()) {
      if (count === 1) return 'يوجد كويز عام واحد لهذا الصف';
      if (count === 2) return 'يوجد كويزان عامان لهذا الصف';
      const label = count >= 3 && count <= 10 ? `${count} كويزات عامة` : `${count} كويز عام`;
      return `يوجد ${label} لهذا الصف`;
    }
    return `${count} ${count === 1 ? 'general quiz' : 'general quizzes'} available for this grade`;
  }

  formatQuizMeta(quiz: Pick<GradePreviewQuizItem, 'questionsCount' | 'durationMinutes'>): string {
    const qCount = quiz.questionsCount;
    const mins = quiz.durationMinutes;
    if (this.langService.isArabic()) {
      const qLabel = qCount >= 3 && qCount <= 10 ? `${qCount} أسئلة` : `${qCount} سؤال`;
      return `${qLabel} • ${mins} د`;
    }
    return `${qCount} Q • ${mins} min`;
  }

  formatLectureOrder(order: number): string {
    const safe = order > 0 ? order : 1;
    return safe < 10 ? `0${safe}` : `${safe}`;
  }

  // =========================================================================
  // Internal State Helpers
  // =========================================================================

  private initializeFromInputsAndLoad(activeTerm: AcademicTermCode): void {
    this.userChangedScope = false;
    const initCurr = this.initialCurriculum() || 'EGYPTIAN';
    const initGulf = this.initialGulfCountry() || 'SA';
    const initGrade = (this.initialGrade() || '').trim();
    const initDiv =
      initCurr === 'INTERNATIONAL'
        ? this.catalog.detectIntlDivisionForGrade(initGrade) || this.initialIntlDivision() || 'AMERICAN_CURRICULUM'
        : this.initialIntlDivision() || 'AMERICAN_CURRICULUM';

    this.previewCurriculum.set(initCurr);
    this.previewTerm.set(activeTerm);
    this.previewGulfCountry.set(initGulf);
    this.previewIntlDivision.set(initDiv);

    const options = this.gradeOptions();
    const canKeepInitialGrade =
      Boolean(initGrade) &&
      (options.some((g) => g.code === initGrade) ||
        !this.isCanonicalGradeOfOtherCurriculum(initCurr, initGrade));
    const resolvedGrade = canKeepInitialGrade
      ? initGrade
      : this.pickDefaultGrade(options) || initGrade;

    this.previewGrade.set(resolvedGrade);
    this.activeTab.set('LECTURES');
    this.closeLectureViewer();
    this.loadCurrentGradeContent(activeTerm);

    this.tracksSub?.unsubscribe();
    this.tracksSub = this.catalog.loadTracksMetadata().subscribe(() => {
      if (!this.isOpen() || this.userChangedScope) return;
      const currentGrade = this.previewGrade();
      if (this.previewCurriculum() === 'INTERNATIONAL' && currentGrade) {
        const detectedDiv = this.catalog.detectIntlDivisionForGrade(currentGrade);
        if (detectedDiv && detectedDiv !== this.previewIntlDivision()) {
          this.previewIntlDivision.set(detectedDiv);
        }
      }
      if (!currentGrade) {
        const nextGrade = this.pickDefaultGrade(this.gradeOptions());
        if (nextGrade) {
          this.previewGrade.set(nextGrade);
          this.loadCurrentGradeContent(this.previewTerm());
        }
      }
    });
  }

  private isCanonicalGradeOfOtherCurriculum(curr: CurriculumCode, gradeCode: string): boolean {
    const ownCanonical = CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr);
    if (ownCanonical?.grades.some((g) => g.code === gradeCode)) {
      return false;
    }
    return CANONICAL_CURRICULUM_TREE.some(
      (c) => c.code !== curr && c.grades.some((g) => g.code === gradeCode)
    );
  }

  private loadCurrentGradeContent(activeTerm: AcademicTermCode): void {
    this.loadSub?.unsubscribe();
    this.loadSub = null;

    const curr = this.previewCurriculum();
    const grade = this.previewGrade();
    if (!grade) {
      this.previewUnits.set([]);
      this.previewQuizzes.set([]);
      this.isLoading.set(false);
      this.errorMessage.set(null);
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.loadSub = this.previewService.loadGradePreview(curr, grade, activeTerm).subscribe({
      next: (data) => {
        this.previewUnits.set(data.units);
        this.previewQuizzes.set(data.quizzes);
        this.isLoading.set(false);
      },
      error: () => {
        this.previewUnits.set([]);
        this.previewQuizzes.set([]);
        this.isLoading.set(false);
        this.errorMessage.set(
          this.langService.isArabic() ? 'تعذر تحميل المحتوى' : 'Failed to load content'
        );
      }
    });
  }

  private teardownActiveState(): void {
    this.loadSub?.unsubscribe();
    this.loadSub = null;
    this.closeLectureViewer();
  }

  private pickDefaultGrade(options: readonly IGradeOption[]): string {
    if (!options || options.length === 0) return '';
    const active = this.catalog.activeGrades();
    const firstActive = options.find((g) => active.includes(g.code));
    return firstActive ? firstActive.code : options[0].code;
  }
}
