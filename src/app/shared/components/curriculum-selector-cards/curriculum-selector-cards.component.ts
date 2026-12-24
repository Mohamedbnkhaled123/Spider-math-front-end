import {
  Component, ChangeDetectionStrategy, signal, computed, input, output, inject, effect,
  OnInit, AfterViewInit, OnDestroy, ElementRef, viewChild, NgZone, PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { AppIconName } from '../app-icon/app-icon.component';
import { ComingSoonModalComponent } from '../coming-soon-modal/coming-soon-modal.component';
import {
  CurriculumCode, AcademicTermCode, curriculumHasTerms, IInternationalStageDefinition,
  GULF_COUNTRIES_DATA, IGulfCountryData, IGulfStageDefinition, findGulfCountry
} from '../../../core/constants/curriculum-tree.constant';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import {
  ICurriculumTreeItem, IGradeQuizzesResponse, IGradeQuizItem
} from '../../../core/services/public-discovery.models';
import {
  ICurriculumSelection, ICurriculumUiCard, IGradeLevelAvailability, IStageGradesGroup,
  IPersistedCurriculumPanelState, CURRICULUM_PANEL_STORAGE_KEY,
  buildInitialExpandedAccordions, buildPlacementQueryParams, buildQuizStartConfirmConfig,
  getCustomEgyptianGrades, buildStagedGradeGroups, resolveOtherEgyptianStageLabelFromCard,
  buildGuestQuizReturnUrl, isFreeLectureItem, resolveLockedLectureTitle, resolveLockedQuizTitle,
  buildLockedUnitWhatsAppUrl, scrollFirstVisibleSelector, mapUnitPreviewAssessments
} from './curriculum-selector-cards.models';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ThemeService } from '../../../core/seo-theme-i18n/theme.service';
import { getUnitMathTheme, isUnitContentEmpty } from '../../../core/utils/unit-math-art.util';
import { hasItemDiscount, getItemDiscountPercentage, getItemOriginalPriceEgp } from '../../../core/utils/unit-pricing.util';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { CurriculumSilkCanvasEngine } from './curriculum-silk-canvas.engine';
import {
  StageFilterType, matchesStageFilter, buildCurriculumUiCards, buildInternationalDivisions,
  resolveGulfStageGrades, resolveOtherSubgroupGrades, resolveCustomStageLabel,
  resolveDivisionIcon, resolveGradeMathIcon, resolveGradeDisplayTitle, resolveGradeStageLabel,
  resolveGradeSubtitle, resolveGulfCountryShortNameAr, resolveCurriculumSummary,
  resolveCurriculumBranches, resolveCurriculumBgImage, resolveCurriculumBgSrcset
} from './curriculum-grade-resolver.util';
import { CurriculumTrackPanelComponent } from './curriculum-track-panel/curriculum-track-panel.component';
import { CurriculumModalsComponent } from './curriculum-modals/curriculum-modals.component';
import { ProgressiveBlurImgDirective } from '../../directives/progressive-blur-img.directive';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { readSessionUiState, writeSessionUiState } from '../../../core/utils/session-ui-state.util';

export type { StageFilterType } from './curriculum-grade-resolver.util';

@Component({
  selector: 'app-curriculum-selector-cards',
  standalone: true,
  imports: [CommonModule, ComingSoonModalComponent, CurriculumTrackPanelComponent, CurriculumModalsComponent, ProgressiveBlurImgDirective],
  templateUrl: './curriculum-selector-cards.component.html',
  styleUrl: './curriculum-selector-cards.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumSelectorCardsComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly router = inject(Router);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  readonly langService = inject(LangService);
  readonly themeService = inject(ThemeService);
  readonly authService = inject(AuthService);

  readonly initialCurriculum = input<CurriculumCode>('EGYPTIAN');
  readonly initialGrade = input<string>('SEC_3');
  readonly initialTerm = input<AcademicTermCode>('TERM_1');
  readonly showDetails = input<boolean>(true);
  readonly landingUnitIds = input<string[] | undefined>();
  readonly selectionChange = output<ICurriculumSelection>();

  readonly selectedCurriculumCode = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGradeCode = signal<string>('SEC_3');
  readonly selectedTermCode = signal<AcademicTermCode>('TERM_1');
  readonly currentCurriculumHasTerms = computed<boolean>(() => curriculumHasTerms(this.selectedCurriculumCode(), this.selectedGradeCode(), this.discoveryService.curriculaTracks()));
  readonly dynamicTree = signal<ICurriculumTreeItem[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly publishedUnits = signal<any[]>([]);
  readonly isLoadingUnits = signal<boolean>(false);

  readonly selectedUnitForPreview = signal<any | null>(null);
  readonly unitLectures = signal<any[]>([]);
  readonly unitAssessments = signal<IGradeQuizItem[]>([]);
  readonly isLoadingUnitContents = signal<boolean>(false);
  readonly showAuthGateModal = signal<boolean>(false);
  readonly authGateActionMessage = signal<string>('');
  readonly gradeQuizzesData = signal<IGradeQuizzesResponse>({ units: [], generalQuizzes: [] });
  readonly pendingTargetUrl = signal<string | null>(null);
  readonly isLoadingGradeQuizzes = signal<boolean>(false);
  readonly expandedUnitAccordions = signal<Set<string>>(new Set());
  readonly showLockedContentModal = signal<boolean>(false);
  readonly lockedContentTitle = signal<string>('');
  readonly landingData = signal<any>(null);
  readonly showComingSoonModal = signal<boolean>(false);
  readonly comingSoonUnitTitle = signal<string>('');
  readonly toastMessage = signal<string | null>(null);

  readonly isTrackModalOpen = signal<boolean>(false);
  readonly modalStep = signal<'GRADES' | 'UNITS'>('GRADES');
  readonly activeStageFilter = signal<StageFilterType>('ALL');
  readonly selectedIntlDivision = signal<'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'>('AMERICAN_CURRICULUM');
  readonly selectedGulfCountry = signal<'SA' | 'QA' | 'AE' | 'KW'>('SA');
  readonly gulfCountries = GULF_COUNTRIES_DATA;

  readonly desktopContainerRef = viewChild<ElementRef<HTMLDivElement>>('desktopCurriculaContainer');
  readonly spiderDesktopRef = viewChild<ElementRef<HTMLImageElement>>('spiderMascotDesktop');
  readonly silkCanvasDesktopRef = viewChild<ElementRef<HTMLCanvasElement>>('silkCanvasDesktop');
  readonly silkCanvasMobileRef = viewChild<ElementRef<HTMLCanvasElement>>('silkCanvasMobile');
  readonly mobileContainerRef = viewChild<ElementRef<HTMLDivElement>>('mobileCurriculaContainer');
  readonly spiderMobileRef = viewChild<ElementRef<HTMLImageElement>>('spiderMascotMobile');

  private readonly silkEngine = new CurriculumSilkCanvasEngine();
  private isCurriculumTreeRequested = false;
  private isActiveGradesRequested = false;
  private hasInitializedPanelState = false;
  private pendingReloadPreviewUnitId: string | null = null;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly supportWhatsappNumber = computed<string>(() =>
    this.landingData()?.whatsappSupportNumber || this.landingData()?.contactChannels?.support_whatsapp || this.landingData()?.contactChannels?.subscription_whatsapp || '01012345678'
  );

  readonly whatsappSubscriptionUrl = computed<string>(() => buildLockedUnitWhatsAppUrl({
    supportPhone: this.supportWhatsappNumber(), unitTitle: this.lockedContentTitle(),
    curriculum: this.selectedCurriculum(), curriculumCode: this.selectedCurriculumCode(),
    gradeLabel: this.currentSelectedGrade() ? this.getGradeDisplayTitle(this.currentSelectedGrade()!) : this.selectedGradeCode(),
    gradeLevel: this.selectedGradeCode(), tracks: this.discoveryService.curriculaTracks(),
    hasTerms: this.currentCurriculumHasTerms(), termCode: this.currentCurriculumHasTerms() ? this.selectedTermCode() : null,
    studentName: this.authService.currentUser()?.full_name, studentCode: this.authService.currentUser()?.student_ha_code,
    isAr: this.langService.isArabic()
  }));

  readonly totalGradeQuizzesCount = computed<number>(() =>
    (this.gradeQuizzesData().units || []).reduce((sum, u) => sum + (u.quizzes?.length || 0), 0) + (this.gradeQuizzesData().generalQuizzes?.length || 0)
  );

  readonly curriculumCards = computed<ICurriculumUiCard[]>(() =>
    buildCurriculumUiCards(this.dynamicTree(), this.discoveryService.curriculaTracks(), (code) => this.discoveryService.isGradeActive(code))
  );
  readonly topCurricula = computed<ICurriculumUiCard[]>(() => this.curriculumCards().slice(0, 2));
  readonly bottomCurricula = computed<ICurriculumUiCard[]>(() => this.curriculumCards().slice(2, 4));
  readonly selectedCurriculum = computed<ICurriculumUiCard>(() => {
    const cards = this.curriculumCards();
    return cards.find((c) => c.code === this.selectedCurriculumCode()) ?? cards[0];
  });

  readonly filteredGradesForModal = computed<IGradeLevelAvailability[]>(() => {
    const curr = this.selectedCurriculum();
    if (!curr) return [];
    const activeOnly = curr.availableGrades.filter((g) => g.isActive ?? this.discoveryService.isGradeActive(g.code));
    const filter = this.activeStageFilter();
    return filter === 'ALL' ? activeOnly : activeOnly.filter((g) => matchesStageFilter(g, filter));
  });

  readonly intlDivisions = computed(() => buildInternationalDivisions(this.discoveryService.curriculaTracks()));
  readonly activeIntlDivision = computed(() => this.intlDivisions().find((d) => d.code === this.selectedIntlDivision()) || this.intlDivisions()[0]);
  readonly activeGulfCountry = computed<IGulfCountryData>(() => findGulfCountry(this.selectedGulfCountry()) || GULF_COUNTRIES_DATA[0]);

  readonly currentSelectedGrade = computed<IGradeLevelAvailability | undefined>(() => {
    const curr = this.selectedCurriculum();
    return curr ? curr.availableGrades.find((g) => g.code === this.selectedGradeCode()) || curr.availableGrades[0] : undefined;
  });

  readonly hasOtherGradesForActiveTrack = computed<boolean>(() => {
    const code = this.selectedCurriculumCode();
    if (code === 'INTERNATIONAL') return this.hasOtherIntlGrades();
    if (code === 'GULF') return this.hasOtherGulfGrades();
    return this.hasOtherEgyptianGrades();
  });

  readonly otherStageLabelForActiveTrack = computed<string>(() => {
    const isAr = this.langService.isArabic();
    const code = this.selectedCurriculumCode();
    if (code === 'INTERNATIONAL') return this.getOtherIntlStageLabel(isAr);
    if (code === 'GULF') return this.getOtherGulfStageLabel(isAr);
    return this.getOtherEgyptianStageLabel(isAr);
  });

  readonly stagedGradeGroupsForPanel = computed<IStageGradesGroup[]>(() => buildStagedGradeGroups({
    curriculumCode: this.selectedCurriculumCode(), isAr: this.langService.isArabic(),
    activeIntlDivision: this.activeIntlDivision(), activeGulfCountry: this.activeGulfCountry(),
    getIntlStageGrades: (s) => this.getIntlStageGrades(s), getOtherIntlGrades: () => this.getOtherIntlGrades(),
    getOtherIntlStageLabel: (ar) => this.getOtherIntlStageLabel(ar), getGulfStageGrades: (s) => this.getGulfStageGrades(s),
    getOtherGulfGrades: () => this.getOtherGulfGrades(), getOtherGulfStageLabel: (ar) => this.getOtherGulfStageLabel(ar)
  }));

  constructor() {
    effect(() => {
      const term = this.initialTerm();
      if (term) {
        this.selectedTermCode.set(term);
        if (this.isTrackModalOpen() && this.modalStep() === 'UNITS') this.loadUnitsForSelection();
      }
    });

    effect(() => {
      this.themeService.isDark();
      this.langService.currentLang();
      if (isPlatformBrowser(this.platformId)) this.silkEngine.scheduleRender();
    });

    effect(() => {
      if (!this.hasInitializedPanelState || !isPlatformBrowser(this.platformId)) return;
      writeSessionUiState<IPersistedCurriculumPanelState>(CURRICULUM_PANEL_STORAGE_KEY, this.isTrackModalOpen() ? {
        curriculumCode: this.selectedCurriculumCode(), gradeCode: this.selectedGradeCode(),
        modalStep: this.modalStep(), stageFilter: this.activeStageFilter(),
        gulfCountry: this.selectedGulfCountry(), intlDivision: this.selectedIntlDivision(),
        previewUnitId: this.selectedUnitForPreview()?._id || this.pendingReloadPreviewUnitId || null
      } : null);
    });

    effect(() => {
      const targetId = this.pendingReloadPreviewUnitId;
      const units = this.publishedUnits();
      if (!targetId || !units.length) return;
      const match = units.find((u) => (u._id || u.id) === targetId);
      if (match) { this.pendingReloadPreviewUnitId = null; this.openUnitPreview(match); }
    });
  }

  ngOnInit(): void {
    this.selectedCurriculumCode.set(this.initialCurriculum());
    this.selectedGradeCode.set(this.initialGrade());
    this.selectedTermCode.set(this.initialTerm());
    const saved = isPlatformBrowser(this.platformId) && this.reloadState.isReloadSession()
      ? readSessionUiState<IPersistedCurriculumPanelState>(CURRICULUM_PANEL_STORAGE_KEY) : null;
    if (saved?.curriculumCode) {
      this.ensureCurriculumTreeLoaded();
      this.ensureActiveGradesLoaded();
      this.selectedCurriculumCode.set(saved.curriculumCode);
      if (saved.gulfCountry) this.selectedGulfCountry.set(saved.gulfCountry);
      if (saved.intlDivision) this.selectedIntlDivision.set(saved.intlDivision);
      if (saved.stageFilter) this.activeStageFilter.set(saved.stageFilter);
      if (saved.gradeCode) this.selectedGradeCode.set(saved.gradeCode);
      this.modalStep.set(saved.modalStep === 'UNITS' ? 'UNITS' : 'GRADES');
      if (saved.previewUnitId) this.pendingReloadPreviewUnitId = saved.previewUnitId;
      this.isTrackModalOpen.set(true);
      this.emitSelection();
      if (saved.modalStep === 'UNITS') this.loadUnitsForSelection();
    }
    this.hasInitializedPanelState = true;

    this.discoveryService.getLandingData().subscribe({
      next: (data) => {
        this.landingData.set(data);
        const serverActiveTerm = (data?.activeAcademicTerm || (data as any)?.active_academic_term) as AcademicTermCode | undefined;
        if (serverActiveTerm && this.selectedTermCode() !== serverActiveTerm) {
          this.selectedTermCode.set(serverActiveTerm);
          if (this.isTrackModalOpen() && this.modalStep() === 'UNITS') this.loadUnitsForSelection();
        }
      },
      error: () => {}
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.ngZone.runOutsideAngular(() => {
      this.silkEngine.attach({
        getDesktopContainer: () => this.desktopContainerRef()?.nativeElement,
        getDesktopSpider: () => this.spiderDesktopRef()?.nativeElement,
        getDesktopCanvas: () => this.silkCanvasDesktopRef()?.nativeElement,
        getMobileContainer: () => this.mobileContainerRef()?.nativeElement,
        getMobileSpider: () => this.spiderMobileRef()?.nativeElement,
        getMobileCanvas: () => this.silkCanvasMobileRef()?.nativeElement,
        isDarkTheme: () => this.themeService.isDark(),
        isTrackModalOpen: () => this.isTrackModalOpen(),
        onFirstVisible: () => this.ngZone.run(() => { this.ensureCurriculumTreeLoaded(); this.ensureActiveGradesLoaded(); })
      });
    });
  }

  ngOnDestroy(): void {
    this.unitsSelectionSub?.unsubscribe();
    this.gradeQuizzesSub?.unsubscribe();
    this.silkEngine.destroy();
    this.timers.forEach((id) => clearTimeout(id));
    this.timers.clear();
  }

  private ensureCurriculumTreeLoaded(): void {
    if (this.isCurriculumTreeRequested) return;
    this.isCurriculumTreeRequested = true;
    this.discoveryService.getCurriculumTree().subscribe({
      next: (tree) => { this.dynamicTree.set(tree); this.isLoading.set(false); },
      error: () => { this.isCurriculumTreeRequested = false; this.isLoading.set(false); }
    });
  }

  private ensureActiveGradesLoaded(): void {
    if (this.isActiveGradesRequested) return;
    this.isActiveGradesRequested = true;
    this.discoveryService.loadActiveGradesAndTracks().subscribe({ error: () => { this.isActiveGradesRequested = false; } });
  }

  selectIntlDivision(code: 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'): void {
    this.selectedIntlDivision.set(code);
    if (this.activeStageFilter() === 'OTHER' && !this.hasOtherIntlGrades()) this.activeStageFilter.set('ALL');
  }

  selectGulfCountry(code: 'SA' | 'QA' | 'AE' | 'KW'): void {
    this.selectedGulfCountry.set(code);
    if (this.activeStageFilter() === 'OTHER' && !this.hasOtherGulfGrades()) this.activeStageFilter.set('ALL');
  }

  getGulfCountryShortNameAr(code: string): string { return resolveGulfCountryShortNameAr(code); }
  getDivisionIcon(name?: string, code?: string): AppIconName { return resolveDivisionIcon(name, code); }
  getGradeMathIcon(code: string) { return resolveGradeMathIcon(code); }
  getGradeSubtitle(grade: IGradeLevelAvailability): string { return resolveGradeSubtitle(grade, this.langService.isArabic()); }
  getGradeDisplayTitle(grade: IGradeLevelAvailability): string {
    return resolveGradeDisplayTitle(grade, this.selectedCurriculumCode(), this.activeGulfCountry(), this.langService.isArabic());
  }
  getGradeStageLabel(grade: IGradeLevelAvailability): string { return resolveGradeStageLabel(grade, this.langService.isArabic()); }
  getCurriculumSummary(code: CurriculumCode): string { return resolveCurriculumSummary(code, this.langService.isArabic()); }
  getCurriculumBranches(code: CurriculumCode): string { return resolveCurriculumBranches(code, this.langService.isArabic()); }
  getCurriculumBgImage(code: CurriculumCode): string { return resolveCurriculumBgImage(code); }
  getCurriculumBgSrcset(code: CurriculumCode): string { return resolveCurriculumBgSrcset(code); }

  getIntlStageGrades(stage: IInternationalStageDefinition): IGradeLevelAvailability[] {
    if (this.activeStageFilter() === 'OTHER') return [];
    const filtered = this.filteredGradesForModal();
    return stage.gradeCodes.map((code) => filtered.find((g) => g.code === code)).filter((g): g is IGradeLevelAvailability => Boolean(g));
  }

  getGulfStageGrades(stage: IGulfStageDefinition): IGradeLevelAvailability[] {
    return resolveGulfStageGrades(this.selectedCurriculum(), this.activeGulfCountry(), stage, this.activeStageFilter(), (c) => this.discoveryService.isGradeActive(c));
  }

  getOtherGulfGrades(): IGradeLevelAvailability[] {
    const country = this.activeGulfCountry();
    return resolveOtherSubgroupGrades(this.selectedCurriculum(), 'GULF', new Set(country.stages.flatMap((s) => s.gradeCodes)), this.activeStageFilter(), (c) => this.discoveryService.isGradeActive(c), 'countryCode', country.code, this.langService.isArabic());
  }

  hasOtherGulfGrades(): boolean {
    const country = this.activeGulfCountry();
    return resolveOtherSubgroupGrades(this.selectedCurriculum(), 'GULF', new Set(country.stages.flatMap((s) => s.gradeCodes)), this.activeStageFilter(), (c) => this.discoveryService.isGradeActive(c), 'countryCode', country.code, this.langService.isArabic(), true).length > 0;
  }

  getOtherIntlGrades(): IGradeLevelAvailability[] {
    const div = this.activeIntlDivision();
    return resolveOtherSubgroupGrades(this.selectedCurriculum(), 'INTERNATIONAL', new Set(div.stages.flatMap((s) => s.gradeCodes)), this.activeStageFilter(), (c) => this.discoveryService.isGradeActive(c), 'divisionCode', div.code, this.langService.isArabic());
  }

  hasOtherIntlGrades(): boolean {
    const div = this.activeIntlDivision();
    return resolveOtherSubgroupGrades(this.selectedCurriculum(), 'INTERNATIONAL', new Set(div.stages.flatMap((s) => s.gradeCodes)), this.activeStageFilter(), (c) => this.discoveryService.isGradeActive(c), 'divisionCode', div.code, this.langService.isArabic(), true).length > 0;
  }

  hasOtherEgyptianGrades(): boolean {
    return getCustomEgyptianGrades(this.selectedCurriculum(), (c) => this.discoveryService.isGradeActive(c)).length > 0;
  }

  getOtherGulfStageLabel(isAr: boolean): string { return resolveCustomStageLabel(this.getOtherGulfGrades(), isAr, 'صفوف دراسية أخرى'); }
  getOtherIntlStageLabel(isAr: boolean): string { return resolveCustomStageLabel(this.getOtherIntlGrades(), isAr, 'صفوف دراسية دولية أخرى'); }
  getOtherEgyptianStageLabel(isAr: boolean): string {
    return resolveOtherEgyptianStageLabelFromCard(this.selectedCurriculum(), (c) => this.discoveryService.isGradeActive(c), isAr);
  }

  private unitsSelectionSub?: Subscription;
  private gradeQuizzesSub?: Subscription;
  private unitsLoadGeneration = 0;
  private gradeQuizzesGeneration = 0;

  loadUnitsForSelection(): void {
    this.unitsSelectionSub?.unsubscribe();
    const generation = ++this.unitsLoadGeneration;
    this.isLoadingUnits.set(true);
    this.loadGradeQuizzes();
    const term = this.currentCurriculumHasTerms() ? this.selectedTermCode() : undefined;
    this.unitsSelectionSub = this.discoveryService.getUnitsCatalog(this.selectedCurriculumCode(), this.selectedGradeCode(), term).subscribe({
      next: (units) => {
        if (generation !== this.unitsLoadGeneration) return;
        const allowedIds = this.landingUnitIds();
        this.publishedUnits.set(allowedIds && allowedIds.length > 0 ? (units || []).filter((u) => allowedIds.includes(u._id)) : units || []);
        this.isLoadingUnits.set(false);
      },
      error: () => {
        if (generation !== this.unitsLoadGeneration) return;
        this.publishedUnits.set([]);
        this.isLoadingUnits.set(false);
      }
    });
  }

  loadGradeQuizzes(): void {
    this.gradeQuizzesSub?.unsubscribe();
    const generation = ++this.gradeQuizzesGeneration;
    this.isLoadingGradeQuizzes.set(true);
    const term = this.currentCurriculumHasTerms() ? this.selectedTermCode() : undefined;
    this.gradeQuizzesSub = this.discoveryService.getGradeQuizzes(this.selectedCurriculumCode(), this.selectedGradeCode(), term).subscribe({
      next: (res) => {
        if (generation !== this.gradeQuizzesGeneration) return;
        this.gradeQuizzesData.set(res || { units: [], generalQuizzes: [] });
        this.expandedUnitAccordions.set(buildInitialExpandedAccordions(res));
        this.isLoadingGradeQuizzes.set(false);
      },
      error: () => {
        if (generation !== this.gradeQuizzesGeneration) return;
        this.gradeQuizzesData.set({ units: [], generalQuizzes: [] });
        this.isLoadingGradeQuizzes.set(false);
      }
    });
  }

  toggleUnitAccordion(unitId: string): void {
    this.viewTransition.run(() => {
      this.expandedUnitAccordions.update((set) => {
        const next = new Set(set);
        if (next.has(unitId)) next.delete(unitId);
        else next.add(unitId);
        return next;
      });
    });
  }

  isUnitExpanded(unitId: string): boolean { return this.expandedUnitAccordions().has(unitId); }

  onQuizClick(quiz: IGradeQuizItem): void {
    if (!quiz.isFree) { this.openLockedContentModal(resolveLockedQuizTitle(quiz, this.langService.isArabic())); return; }
    if (this.authService.isAuthenticated()) {
      this.closeTrackModalImmediate();
      if (quiz.isPlacementTest) {
        this.router.navigate(['/placement-test'], {
          queryParams: { curriculum: this.selectedCurriculumCode(), gradeLevel: this.selectedGradeCode(), ...(this.currentCurriculumHasTerms() ? { term: this.selectedTermCode() } : {}), testId: quiz.id }
        });
      } else {
        this.confirmDialogService.confirm(buildQuizStartConfirmConfig(quiz, this.langService.isArabic()))
          .then((confirmed) => { if (confirmed) this.router.navigate(['/student/assessments', quiz.id]); });
      }
      return;
    }
    this.pendingTargetUrl.set(buildGuestQuizReturnUrl(quiz, this.selectedCurriculumCode(), this.selectedGradeCode(), this.currentCurriculumHasTerms() ? this.selectedTermCode() : null, this.discoveryService.curriculaTracks()));
    this.authGateActionMessage.set(this.langService.isArabic() ? 'سجل دخولك لبدء الاختبار.' : 'Sign in to start quiz.');
    this.showAuthGateModal.set(true);
  }

  onLectureClick(lec: any): void {
    if (!isFreeLectureItem(lec)) { this.openLockedContentModal(resolveLockedLectureTitle(lec, this.langService.isArabic())); return; }
    const unitId = this.selectedUnitForPreview()?._id || this.selectedGradeCode();
    if (this.authService.isAuthenticated()) {
      this.closeTrackModalImmediate();
      this.router.navigate(['/student/units', unitId], { queryParams: { lectureId: lec._id || lec.id } });
    } else {
      this.pendingTargetUrl.set(`/student/units/${unitId}?lectureId=${lec._id || lec.id}&returnToHome=true`);
      this.authGateActionMessage.set(this.langService.isArabic() ? 'سجل دخولك للمشاهدة.' : 'Sign in to watch.');
      this.showAuthGateModal.set(true);
    }
  }

  openLockedContentModal(title: string): void { this.viewTransition.run(() => { this.lockedContentTitle.set(title); this.showLockedContentModal.set(true); }); }
  closeLockedContentModal(): void { this.viewTransition.run(() => this.showLockedContentModal.set(false)); }
  openWhatsAppSubscription(): void { if (isPlatformBrowser(this.platformId)) window.open(this.whatsappSubscriptionUrl(), '_blank', 'noopener,noreferrer'); }
  startPlacementExamForGrade(grade: IGradeLevelAvailability): void { this.selectedGradeCode.set(grade.code); this.startPlacementExamForCurrentGrade(); }
  startPlacementExamForCurrentGrade(): void {
    this.closeTrackModalImmediate();
    this.router.navigate(['/placement-test'], {
      queryParams: buildPlacementQueryParams(this.selectedCurriculumCode(), this.selectedGradeCode(), this.currentCurriculumHasTerms(), this.selectedTermCode(), this.selectedGulfCountry(), this.selectedIntlDivision())
    });
  }

  openTrackModal(code: CurriculumCode): void {
    this.silkEngine.stop();
    this.ensureCurriculumTreeLoaded();
    this.ensureActiveGradesLoaded();
    this.selectedCurriculumCode.set(code);
    const curr = this.curriculumCards().find((c) => c.code === code);
    if (curr && curr.availableGrades.length > 0) {
      const activeGrades = curr.availableGrades.filter((g) => g.isActive ?? this.discoveryService.isGradeActive(g.code));
      this.selectedGradeCode.set(activeGrades.length > 0 ? activeGrades[0].code : curr.availableGrades[0].code);
    }
    this.viewTransition.run(() => {
      this.modalStep.set('GRADES');
      this.activeStageFilter.set('ALL');
      this.isTrackModalOpen.set(true);
    });
    this.emitSelection();
    this.scrollTrackPanelIntoView(['.track-panel-glass', '#curriculum-section']);
  }

  handleGradeCardClick(grade: IGradeLevelAvailability): void {
    if (grade.hasPublishedUnits && grade.publishedUnitsCount > 0) this.openGradeUnits(grade.code);
    else this.triggerComingSoon(this.getGradeDisplayTitle(grade));
  }

  private closeTrackModalImmediate(): void {
    this.isTrackModalOpen.set(false);
    this.modalStep.set('GRADES');
  }

  closeTrackModal(): void {
    this.viewTransition.run(() => {
      this.isTrackModalOpen.set(false);
      this.modalStep.set('GRADES');
    });
    if (isPlatformBrowser(this.platformId)) {
      this.ngZone.runOutsideAngular(() => this.scheduleTimer('silk', () => this.silkEngine.scheduleRender(), 60));
    }
  }

  setStageFilter(filter: StageFilterType): void { this.viewTransition.run(() => this.activeStageFilter.set(filter)); }
  backToGrades(): void { this.viewTransition.run(() => this.modalStep.set('GRADES')); }
  selectCurriculum(code: CurriculumCode): void { this.openTrackModal(code); }
  selectGrade(gradeCode: string): void { this.selectedGradeCode.set(gradeCode); this.emitSelection(); this.loadUnitsForSelection(); }
  selectTerm(term: AcademicTermCode): void { this.selectedTermCode.set(term); this.emitSelection(); this.loadUnitsForSelection(); }
  openGradeUnits(gradeCode: string): void {
    // Update selected grade synchronously BEFORE emit/fetch because document.startViewTransition runs asynchronously.
    this.selectedGradeCode.set(gradeCode);
    this.viewTransition.run(() => {
      this.modalStep.set('UNITS');
    });
    this.emitSelection();
    this.loadUnitsForSelection();
    this.scrollTrackPanelIntoView(['.track-panel-glass']);
  }
  getUnitMathArt(unit: any, idx: number) { return getUnitMathTheme(unit, idx); }
  isUnitEmpty(unit: any): boolean { return isUnitContentEmpty(unit); }
  hasDiscount(unit: any): boolean { return hasItemDiscount(unit); }
  getDiscountPercentage(unit: any): number { return getItemDiscountPercentage(unit); }
  getOriginalPrice(unit: any): number { return getItemOriginalPriceEgp(unit); }
  handleUnitCardClick(unit: any): void { if (this.isUnitEmpty(unit)) this.triggerComingSoon(unit?.title_ar || unit?.title_en); else this.openUnitPreview(unit); }
  closeComingSoonModal(): void { this.viewTransition.run(() => this.showComingSoonModal.set(false)); }
  closeUnitPreview(): void { this.viewTransition.run(() => { this.selectedUnitForPreview.set(null); this.unitLectures.set([]); this.unitAssessments.set([]); }); }
  onUnitPreviewAssessmentClick(asm: IGradeQuizItem): void { this.closeUnitPreview(); this.onQuizClick(asm); }
  closeAuthGateModal(): void { this.viewTransition.run(() => this.showAuthGateModal.set(false)); }

  triggerComingSoon(unitTitle?: string): void {
    const title = unitTitle || (this.langService.isArabic() ? 'الوحدة الدراسية' : 'Study Unit');
    const toast = this.langService.isArabic() ? `قريباً — "${title}".` : `Coming Soon — "${title}".`;
    this.viewTransition.run(() => {
      this.comingSoonUnitTitle.set(title);
      this.showComingSoonModal.set(true);
      this.toastMessage.set(toast);
    });
    this.scheduleTimer('toast', () => { if (this.toastMessage() === toast) this.toastMessage.set(null); }, 4500);
  }

  openUnitPreview(unit: any): void {
    if (this.isUnitEmpty(unit)) { this.triggerComingSoon(unit?.title_ar || unit?.title_en); return; }
    this.viewTransition.run(() => {
      this.selectedUnitForPreview.set(unit);
      this.isLoadingUnitContents.set(true);
    });
    this.discoveryService.getUnitContents(unit._id).subscribe({
      next: (data) => { this.unitLectures.set(data?.lectures || []); this.unitAssessments.set(mapUnitPreviewAssessments(data?.assessments)); this.isLoadingUnitContents.set(false); },
      error: () => { this.unitLectures.set([]); this.unitAssessments.set([]); this.isLoadingUnitContents.set(false); }
    });
  }

  attemptWatchLecture(unit: any): void {
    if (this.isUnitEmpty(unit)) { this.triggerComingSoon(unit?.title_ar || unit?.title_en); return; }
    if (unit?.isSubscribed) { this.closeTrackModalImmediate(); this.router.navigate(['/student/units', unit._id]); }
    else this.openLockedContentModal(unit?.title_ar || unit?.title_en || (this.langService.isArabic() ? 'الوحدة الدراسية' : 'Study Unit'));
  }
  goToLogin(): void {
    const returnUrl = this.pendingTargetUrl();
    this.showAuthGateModal.set(false);
    this.router.navigate(['/login'], returnUrl ? { queryParams: { returnUrl } } : undefined);
  }
  goToSignup(): void {
    const returnUrl = this.pendingTargetUrl();
    this.showAuthGateModal.set(false);
    this.router.navigate(['/login'], { queryParams: { mode: 'signup', ...(returnUrl ? { returnUrl } : {}) } });
  }

  private scrollTrackPanelIntoView(selectors: string | readonly string[], retryCount = 0): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const ordered = Array.isArray(selectors) ? selectors : [selectors];
    this.scheduleTimer('scroll', () => {
      if (!scrollFirstVisibleSelector(ordered, retryCount > 0) && retryCount === 0) {
        this.scrollTrackPanelIntoView(ordered, 1);
      }
    }, 60);
  }

  private scheduleTimer(key: string, fn: () => void, ms: number): void {
    const prev = this.timers.get(key);
    if (prev !== undefined) clearTimeout(prev);
    this.timers.set(key, setTimeout(() => { this.timers.delete(key); fn(); }, ms));
  }

  private emitSelection(): void {
    this.selectionChange.emit({
      curriculum: this.selectedCurriculumCode(),
      gradeLevel: this.selectedGradeCode(),
      academicTerm: this.selectedTermCode()
    });
  }
}
