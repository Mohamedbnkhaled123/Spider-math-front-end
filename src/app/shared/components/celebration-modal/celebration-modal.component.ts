import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  input,
  output,
  effect,
  inject,
  PLATFORM_ID,
  OnDestroy,
  ElementRef,
  viewChild
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { getRandomCelebrationPhrase } from './celebration-messages.data';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  CelebrationEffectsController,
  generateCelebrationRibbons,
  RibbonItem
} from './celebration-effects.helper';

export type ResultModalTier = 'perfect' | 'close' | 'encouragement';
export type { RibbonItem };

@Component({
  selector: 'app-celebration-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './celebration-modal.component.html',
  styleUrls: ['./celebration-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CelebrationModalComponent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  readonly langService = inject(LangService, { optional: true });
  private readonly effects = new CelebrationEffectsController(this.isBrowser);

  // Inputs
  readonly isOpen = input<boolean>(false);
  readonly studentName = input<string>('طالب متميز');
  readonly score = input<number>(0);
  readonly totalScore = input<number>(20);
  readonly percentage = input<number | undefined>(undefined);
  readonly rank = input<1 | 2 | 3 | null>(null);
  readonly rankTitle = input<string | undefined>(undefined);
  readonly message = input<string | undefined>(undefined);
  readonly xpEarned = input<number>(100);
  readonly isLevelUp = input<boolean | undefined>(undefined);
  readonly returnUrl = input<string>('/student');
  readonly returnLabel = input<string>('متابعة');
  readonly reviewLabel = input<string>('شوف الإجابات');
  readonly showReviewButton = input<boolean>(true);

  // Outputs
  readonly closed = output<void>();
  readonly returned = output<void>();
  readonly reviewAnswers = output<void>();

  // Template Element References
  readonly lottieFireworksContainer = viewChild<ElementRef<HTMLElement>>(
    'lottieFireworksContainer'
  );

  // State Signals
  readonly isAnimationActive = signal<boolean>(false);
  readonly displayedScore = signal<string>('0/20');
  readonly displayedPercentage = signal<string>('0%');
  readonly displayedXp = signal<string>('+0 XP');
  readonly isLevelUpVisible = signal<boolean>(false);
  readonly selectedCelebrationPhrase = signal<string>(getRandomCelebrationPhrase(100, true));
  readonly starStates = signal<Array<{ on: boolean; lit: boolean }>>([
    { on: false, lit: false },
    { on: false, lit: false },
    { on: false, lit: false }
  ]);
  readonly ribbons = signal<RibbonItem[]>([]);

  // Computed Values
  readonly computedPercentage = computed<number>(() => {
    const tot = this.totalScore();
    const sc = this.score();
    const derived = tot > 0 ? Math.min(100, Math.max(0, Math.round((sc / tot) * 100))) : 0;
    const custom = this.percentage();

    if (custom !== undefined && custom !== null && !isNaN(custom)) {
      const roundedCustom = Math.min(100, Math.max(0, Math.round(custom)));
      if (tot > 0) {
        if (derived < 70 && roundedCustom >= 70) return derived;
        if (sc < tot && roundedCustom === 100) return derived;
      }
      return roundedCustom;
    }

    return derived;
  });

  readonly resultTier = computed<ResultModalTier>(() => {
    const pct = this.computedPercentage();
    if (pct === 100) return 'perfect';
    if (pct >= 70) return 'close';
    return 'encouragement';
  });

  readonly stageImageSrc = computed<string>(() => {
    switch (this.resultTier()) {
      case 'perfect':
        return 'assets/images/celebration-trophy.webp';
      case 'close':
        return 'assets/images/celebration-close.webp';
      case 'encouragement':
        return 'assets/images/encouragement-keep-going.webp';
    }
  });

  readonly isFullCelebration = computed<boolean>(() => this.resultTier() === 'perfect');
  readonly isCelebrationEligible = computed<boolean>(() => this.computedPercentage() >= 70);
  readonly isAboveAverage = computed<boolean>(() => this.isCelebrationEligible());

  readonly computedRank = computed<1 | 2 | 3 | null>(() => {
    if (this.computedPercentage() < 70) return null;
    const r = this.rank();
    if (r === 1 || r === 2 || r === 3) return r;
    const pct = this.computedPercentage();
    if (pct >= 90) return 1;
    if (pct >= 75) return 2;
    if (pct >= 70) return 3;
    return null;
  });

  readonly computedStarsCount = computed<number>(() => {
    const pct = this.computedPercentage();
    if (pct >= 90) return 3;
    if (pct >= 70) return 2;
    return 1;
  });

  readonly computedRankTitle = computed<string>(() => {
    const pct = this.computedPercentage();
    if (pct < 70) {
      return pct >= 50 ? 'مستوى الانطلاق' : 'محاولة تدريبية';
    }
    const custom = this.rankTitle();
    if (custom) {
      if (!(pct < 100 && (custom.includes('العلامة الكاملة') || custom.includes('Perfect Score')))) {
        return custom;
      }
    }
    const r = this.computedRank();
    if (pct === 100) return 'المركز الأول • العلامة الكاملة';
    if (r === 1) return 'المركز الأول • تفوق باهر';
    if (r === 2) return 'المركز الثاني • أداء متميز';
    if (r === 3) return 'المركز الثالث • نتيجة رائعة';
    if (pct >= 85) return 'أداء متفوق';
    return 'نتيجة متميزة';
  });

  readonly computedMessage = computed<string>(() => this.message() || this.selectedCelebrationPhrase());

  readonly nameFontSize = computed<string>(() => {
    const len = (this.studentName() || '').trim().length;
    if (len <= 12) return '4.6cqw';
    if (len <= 18) return '4.0cqw';
    if (len <= 26) return '3.4cqw';
    if (len <= 34) return '2.9cqw';
    return '2.5cqw';
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const eligible = this.isCelebrationEligible();
      const pct = this.computedPercentage();
      const isAr = this.langService ? this.langService.isArabic() : true;

      if (open) {
        this.selectedCelebrationPhrase.set(getRandomCelebrationPhrase(pct, isAr));
        if (eligible && this.isBrowser) {
          this.playCelebration();
        } else {
          this.prepareEncouragementState();
        }
      } else {
        this.clearAnimationState();
      }
    });
  }

  ngOnDestroy(): void {
    this.clearAnimationState();
  }

  onClose(): void {
    this.clearAnimationState();
    this.closed.emit();
  }

  onBackdropClick(_event: MouseEvent): void {
    this.onClose();
  }

  onReturn(): void {
    this.clearAnimationState();
    this.returned.emit();
  }

  onReviewAnswers(): void {
    this.clearAnimationState();
    this.reviewAnswers.emit();
  }

  private prepareEncouragementState(): void {
    this.clearAnimationState();
    const g = Math.max(0, this.score());
    const tot = Math.max(1, this.totalScore());
    const pct = this.computedPercentage();

    this.displayedScore.set(`${g}/${tot}`);
    this.displayedPercentage.set(`${pct}%`);
    this.displayedXp.set('');
    this.isLevelUpVisible.set(false);
    this.ribbons.set([]);
    this.starStates.set([
      { on: false, lit: false },
      { on: false, lit: false },
      { on: false, lit: false }
    ]);
  }

  private clearAnimationState(): void {
    this.effects.clearAll();
    this.ribbons.set([]);
    this.isAnimationActive.set(false);
  }

  private playCelebration(): void {
    this.clearAnimationState();

    const g = Math.max(0, this.score());
    const tot = Math.max(1, this.totalScore());
    const pct = this.computedPercentage();
    const xp = Math.max(0, this.xpEarned());
    const starsCount = this.computedStarsCount();
    const isAr = this.langService ? this.langService.isArabic() : true;

    this.selectedCelebrationPhrase.set(getRandomCelebrationPhrase(pct, isAr));
    this.displayedScore.set(`0/${tot}`);
    this.displayedPercentage.set('0%');
    this.displayedXp.set('+0 XP');

    const levelUp =
      pct === 100 && (this.isLevelUp() !== undefined ? !!this.isLevelUp() : xp >= 100);
    this.isLevelUpVisible.set(levelUp);

    this.starStates.set([
      { on: starsCount >= 1, lit: false },
      { on: starsCount >= 2, lit: false },
      { on: starsCount >= 3, lit: false }
    ]);

    for (let i = 0; i < starsCount; i++) {
      this.effects.scheduleTimeout(() => {
        this.starStates.update((list) => {
          const updated = [...list];
          if (updated[i]) updated[i] = { ...updated[i], lit: true };
          return updated;
        });
      }, 600 + i * 220);
    }

    if (pct < 70) {
      this.ribbons.set([]);
      this.isLevelUpVisible.set(false);
      return;
    }

    this.ribbons.set(generateCelebrationRibbons(pct));
    this.effects.scheduleTimeout(() => this.isAnimationActive.set(true), 20);

    const isIntScore = Number.isInteger(g);
    this.effects.animateCounter(80, 650, (p) => {
      const curr = p >= 1 ? g : isIntScore ? Math.round(g * p) : Math.round(g * p * 10) / 10;
      this.displayedScore.set(`${curr}/${tot}`);
    });
    this.effects.animateCounter(80, 750, (p) => {
      this.displayedPercentage.set(`${p >= 1 ? pct : Math.round(pct * p)}%`);
    });
    this.effects.animateCounter(80, 700, (p) => {
      this.displayedXp.set(`+${p >= 1 ? xp : Math.round(xp * p)} XP`);
    });

    this.effects.triggerConfetti(pct);

    if (this.isFullCelebration()) {
      this.effects.mountLottieFireworks(() => this.lottieFireworksContainer()?.nativeElement);
    }

    if (pct >= 70) {
      this.effects.playSound(pct < 100);
    }
  }
}
