import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { MistakeBankService } from '../../../core/services/mistake-bank.service';
import {
  IMistakeAssessmentGroup,
  IMistakeBankItem,
  IMistakeBankSummary,
  IMistakePracticeSessionResponse,
  IMistakeTopicGroup,
  MistakeFilterStatus
} from '../../../core/services/mistake-bank.models';
import { MistakeRetakeRunnerComponent } from './mistake-retake-runner/mistake-retake-runner.component';

const EMPTY_SUMMARY: IMistakeBankSummary = {
  totalCount: 0,
  activeCount: 0,
  masteredCount: 0,
  practicedCount: 0,
  totalRetakeAttempts: 0,
  attempt1AccuracyPct: 0,
  retakeMasteryPct: 0,
  retakeImprovementPct: 0
};

@Component({
  selector: 'app-student-mistake-bank-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    MathFormulaComponent,
    MistakeRetakeRunnerComponent
  ],
  templateUrl: './student-mistake-bank-page.component.html',
  styleUrls: ['./student-mistake-bank-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentMistakeBankPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly mistakeBankService = inject(MistakeBankService);
  readonly langService = inject(LangService);

  readonly isLoading = signal<boolean>(true);
  readonly isStartingPractice = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly statusFilter = signal<MistakeFilterStatus>('ALL');
  readonly selectedAssessmentIds = signal<string[]>([]);
  readonly selectedTopicKeys = signal<string[]>([]);

  readonly summary = signal<IMistakeBankSummary>(EMPTY_SUMMARY);
  readonly byAssessment = signal<IMistakeAssessmentGroup[]>([]);
  readonly byTopic = signal<IMistakeTopicGroup[]>([]);
  readonly allItems = signal<IMistakeBankItem[]>([]);
  readonly activePracticeSession = signal<IMistakePracticeSessionResponse | null>(null);

  readonly hasActiveFilters = computed<boolean>(
    () =>
      this.statusFilter() !== 'ALL' ||
      this.selectedAssessmentIds().length > 0 ||
      this.selectedTopicKeys().length > 0
  );

  readonly filteredItems = computed<IMistakeBankItem[]>(() => {
    const status = this.statusFilter();
    const assessmentSet = new Set(this.selectedAssessmentIds());
    const topicSet = new Set(this.selectedTopicKeys());

    return this.allItems().filter((item) => {
      if (status !== 'ALL' && item.status !== status) return false;
      if (assessmentSet.size > 0 && !assessmentSet.has(item.assessmentId)) return false;
      if (topicSet.size > 0 && !topicSet.has(item.topicKey)) return false;
      return true;
    });
  });

  readonly practiceEligibleCount = computed<number>(() => {
    const status = this.statusFilter();
    const items = this.filteredItems();
    if (status === 'MASTERED') return items.length;
    const activeMatching = items.filter((i) => i.status === 'ACTIVE').length;
    return activeMatching > 0 ? activeMatching : items.length;
  });

  ngOnInit(): void {
    const initialTopicKey = (this.route.snapshot.queryParamMap.get('topicKey') || '').trim();
    if (initialTopicKey) {
      this.selectedTopicKeys.set([initialTopicKey]);
    }
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }
    this.loadMistakeBank();
  }

  loadMistakeBank(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.mistakeBankService.getMistakeBank({ status: 'ALL' }).subscribe({
      next: (data) => {
        this.summary.set(data?.summary ?? EMPTY_SUMMARY);
        this.byAssessment.set(data?.byAssessment ?? []);
        this.byTopic.set(data?.byTopic ?? []);
        this.allItems.set(data?.items ?? []);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.error?.message ||
            (this.langService.isArabic()
              ? 'تعذر تحميل بنك الأخطاء حالياً، يرجى المحاولة مرة أخرى.'
              : 'Unable to load Mistake Bank right now.')
        );
      }
    });
  }

  setStatusFilter(status: MistakeFilterStatus): void {
    this.statusFilter.set(status);
  }

  isAssessmentSelected(assessmentId: string): boolean {
    return this.selectedAssessmentIds().includes(assessmentId);
  }

  toggleAssessmentSelection(assessmentId: string): void {
    this.selectedAssessmentIds.update((curr) =>
      curr.includes(assessmentId) ? curr.filter((id) => id !== assessmentId) : [...curr, assessmentId]
    );
  }

  isTopicSelected(topicKey: string): boolean {
    return this.selectedTopicKeys().includes(topicKey);
  }

  toggleTopicSelection(topicKey: string): void {
    this.selectedTopicKeys.update((curr) =>
      curr.includes(topicKey) ? curr.filter((k) => k !== topicKey) : [...curr, topicKey]
    );
  }

  clearAllFilters(): void {
    this.statusFilter.set('ALL');
    this.selectedAssessmentIds.set([]);
    this.selectedTopicKeys.set([]);
  }

  startCustomRetake(override?: {
    assessmentIds?: string[];
    topicKeys?: string[];
    status?: MistakeFilterStatus;
  }): void {
    if (this.isStartingPractice()) return;
    const assessmentIds = override?.assessmentIds ?? this.selectedAssessmentIds();
    const topicKeys = override?.topicKeys ?? this.selectedTopicKeys();
    const effectiveStatus: MistakeFilterStatus =
      override?.status ??
      (this.statusFilter() === 'MASTERED'
        ? 'MASTERED'
        : this.filteredItems().some((i) => i.status === 'ACTIVE')
          ? 'ACTIVE'
          : 'ALL');

    this.isStartingPractice.set(true);
    this.errorMessage.set('');

    this.mistakeBankService
      .createPracticeSession({
        assessmentIds,
        topicKeys,
        status: effectiveStatus,
        limit: 50
      })
      .subscribe({
        next: (session) => {
          this.isStartingPractice.set(false);
          if (!session || session.questions.length === 0) {
            this.errorMessage.set(
              this.langService.isArabic()
                ? 'لا توجد أسئلة مطابقة للفلاتر المحددة للتدريب عليها حالياً.'
                : 'No matching mistakes found for the selected filters.'
            );
            return;
          }
          this.activePracticeSession.set(session);
        },
        error: (err) => {
          this.isStartingPractice.set(false);
          this.errorMessage.set(
            err?.error?.error?.message ||
              (this.langService.isArabic()
                ? 'تعذر بدء جلسة التدريب المخصصة حالياً.'
                : 'Unable to start custom practice session right now.')
          );
        }
      });
  }

  onPracticeRunnerClosed(event: { didSubmit: boolean }): void {
    this.activePracticeSession.set(null);
    if (event.didSubmit) {
      this.loadMistakeBank();
    }
  }

  getAssessmentTypeLabel(type: string): string {
    const isAr = this.langService.isArabic();
    if (type === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
    if (type === 'COMPREHENSIVE_EXAM') return isAr ? 'امتحان شامل' : 'Comprehensive';
    return isAr ? 'كويز' : 'Quiz';
  }
}
