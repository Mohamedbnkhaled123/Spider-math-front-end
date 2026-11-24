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
import confetti from 'canvas-confetti';
import lottie, { AnimationItem } from 'lottie-web';
import { CELEBRATION_FIREWORKS_DATA } from './success-celebration.data';
import { getRandomCelebrationPhrase } from './celebration-messages.data';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

export type ResultModalTier = 'perfect' | 'close' | 'encouragement';

export interface RibbonItem {
  id: number;
  left: string;
  width: string;
  height: string;
  background: string;
  duration: string;
  delay: string;
  transform: string;
}

const RIBBON_GRADIENTS = [
  'linear-gradient(180deg, #ffe27a, #d89a00)', // Gold
  'linear-gradient(180deg, #34d399, #059669)', // Emerald
  'linear-gradient(180deg, #38bdf8, #0284c7)', // Cyan
  'linear-gradient(180deg, #c084fc, #7c3aed)', // Purple
  'linear-gradient(180deg, #fb7185, #e11d48)', // Ruby/Coral
  'linear-gradient(180deg, #fb923c, #ea580c)', // Sunset orange
  'linear-gradient(180deg, #67e8f9, #0891b2)', // Deep Sky
  'linear-gradient(180deg, #fde047, #ca8a04)', // Sun yellow
  'linear-gradient(180deg, #f472b6, #db2777)', // Hot pink
  'linear-gradient(180deg, #ffffff, #cbd5e1)'  // Silver sheen
];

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
  readonly lottieFireworksContainer = viewChild<ElementRef<HTMLElement>>('lottieFireworksContainer');
  private lottieAnim: AnimationItem | null = null;
  private audioElem: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;

  // State Signals
  readonly isAnimationActive = signal<boolean>(false);
  readonly displayedScore = signal<string>('0/20');
  readonly displayedPercentage = signal<string>('0%');
  readonly displayedXp = signal<string>('+0 XP');
  readonly isLevelUpVisible = signal<boolean>(false);
  readonly selectedCelebrationPhrase = signal<string>(
    getRandomCelebrationPhrase(100, true)
  );

  readonly starStates = signal<Array<{ on: boolean; lit: boolean }>>([
    { on: false, lit: false },
    { on: false, lit: false },
    { on: false, lit: false }
  ]);

  readonly ribbons = signal<RibbonItem[]>([]);

  private activeTimers: any[] = [];
  private activeIntervals: any[] = [];
  private activeAnimFrames: number[] = [];

  // Computed Values
  readonly computedPercentage = computed<number>(() => {
    const tot = this.totalScore();
    const sc = this.score();
    const derived = tot > 0 ? Math.min(100, Math.max(0, Math.round((sc / tot) * 100))) : 0;
    const custom = this.percentage();

    if (custom !== undefined && custom !== null && !isNaN(custom)) {
      const roundedCustom = Math.min(100, Math.max(0, Math.round(custom)));
      if (tot > 0) {
        // If derived score ratio is < 70%, custom input cannot bypass suppression (>= 70%)
        if (derived < 70 && roundedCustom >= 70) {
          return derived;
        }
        // If earned score is strictly less than total possible score, custom input cannot claim 100%
        if (sc < tot && roundedCustom === 100) {
          return derived;
        }
      }
      return roundedCustom;
    }

    return derived;
  });

  // User Requirement:
  // - 100% ('perfect'): Trophy image + full celebration (Lottie fireworks, heavy confetti, 65 ribbons, Level Up, fanfare)
  // - 70%-99% ('close'): Books/rocket Spider image + simpler celebration (gentle burst, fewer ribbons, soft chime, no fireworks/Level Up)
  // - < 70% ('encouragement'): Desk Spider "كمل هتقدر" image + ZERO celebration (calm non-celebratory card)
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

  readonly isFullCelebration = computed<boolean>(() => {
    return this.resultTier() === 'perfect';
  });

  // Celebration effects appear ONLY for scores >= 70%.
  readonly isCelebrationEligible = computed<boolean>(() => {
    return this.computedPercentage() >= 70;
  });

  readonly isAboveAverage = computed<boolean>(() => {
    return this.isCelebrationEligible();
  });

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
      if (pct >= 50) return 'مستوى الانطلاق';
      return 'محاولة تدريبية';
    }
    const custom = this.rankTitle();
    // Guard against custom titles falsely claiming Perfect Score ("العلامة الكاملة") when pct < 100
    if (custom) {
      if (pct < 100 && (custom.includes('العلامة الكاملة') || custom.includes('Perfect Score'))) {
        // Suppress false 100% claim and compute appropriate title below
      } else {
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

  readonly computedMessage = computed<string>(() => {
    const custom = this.message();
    if (custom) return custom;
    return this.selectedCelebrationPhrase();
  });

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
          // Play full or simplified celebration sequence (>= 70%)
          this.playCelebration();
        } else {
          // < 70% Encouragement Card: strictly ZERO celebration effects; display score/pct calmly
          this.prepareEncouragementState();
        }
      } else {
        this.clearAnimationState();
      }
    });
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

  ngOnDestroy(): void {
    this.clearAnimationState();
  }

  private clearAnimationState(): void {
    this.stopCelebrationSound();

    this.activeTimers.forEach(t => clearTimeout(t));
    this.activeTimers = [];
    this.activeIntervals.forEach(i => clearInterval(i));
    this.activeIntervals = [];

    if (this.isBrowser) {
      this.activeAnimFrames.forEach(f => cancelAnimationFrame(f));
      this.activeAnimFrames = [];
      try {
        confetti.reset();
      } catch {}
    }

    if (this.lottieAnim) {
      try {
        this.lottieAnim.destroy();
      } catch {}
      this.lottieAnim = null;
    }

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
    const rank = this.computedRank();

    // Pick a random encouraging/celebratory phrase appropriate for the student's score
    const isAr = this.langService ? this.langService.isArabic() : true;
    this.selectedCelebrationPhrase.set(getRandomCelebrationPhrase(pct, isAr));

    // Initialize counters with target values when non-animated or fast tick-up from 0
    this.displayedScore.set(`0/${tot}`);
    this.displayedPercentage.set('0%');
    this.displayedXp.set('+0 XP');

    // Level up badge strictly reserved for 100% Perfect Score celebration
    const levelUp = pct === 100 && (this.isLevelUp() !== undefined ? !!this.isLevelUp() : xp >= 100);
    this.isLevelUpVisible.set(levelUp);

    // Setup stars
    this.starStates.set([
      { on: starsCount >= 1, lit: false },
      { on: starsCount >= 2, lit: false },
      { on: starsCount >= 3, lit: false }
    ]);

    // Schedule star twinkle after pop
    for (let i = 0; i < starsCount; i++) {
      const timer = setTimeout(() => {
        this.starStates.update(list => {
          const updated = [...list];
          if (updated[i]) {
            updated[i] = { ...updated[i], lit: true };
          }
          return updated;
        });
      }, 600 + i * 220);
      this.activeTimers.push(timer);
    }

    // Strictly ZERO celebration for scores < 70%
    if (pct < 70) {
      this.ribbons.set([]);
      this.isLevelUpVisible.set(false);
      return;
    }

    // Generate ribbons density scaled by tier:
    // - 100% (Perfect): 65 ribbons (Maximum celebration)
    // - 85% - 99% (Close - high): 24 ribbons (Simpler than 100%)
    // - 70% - 84% (Close - moderate): 14 ribbons (Simpler & lighter)
    let ribbonCount = 14;
    if (pct === 100) {
      ribbonCount = 65;
    } else if (pct >= 85) {
      ribbonCount = 24;
    }

    const generatedRibbons: RibbonItem[] = [];
    for (let i = 0; i < ribbonCount; i++) {
        const colorGrad = RIBBON_GRADIENTS[i % RIBBON_GRADIENTS.length];
        const left = `${Math.random() * 96 + 2}%`;
        const width = `${(1.6 + Math.random() * 1.0).toFixed(2)}cqw`;
        const height = `${(4.8 + Math.random() * 3.8).toFixed(2)}cqw`;
        const duration = `${(3.2 + Math.random() * 3.2).toFixed(2)}s`;
        const delay = `${(Math.random() * 4.2).toFixed(2)}s`;
        const transform = `rotate(${Math.round(Math.random() * 180)}deg)`;

        generatedRibbons.push({
          id: i,
          left,
          width,
          height,
          background: colorGrad,
          duration,
          delay,
          transform
        });
      }
      this.ribbons.set(generatedRibbons);

    // Trigger stage animation
    setTimeout(() => {
      this.isAnimationActive.set(true);
    }, 20);

    // Responsive counter tick-up so real score is visible immediately (~750ms)
    const isIntScore = Number.isInteger(g);
    this.animateCounter(80, 650, p => {
      const curr = p >= 1
        ? g
        : (isIntScore ? Math.round(g * p) : Math.round(g * p * 10) / 10);
      this.displayedScore.set(`${curr}/${tot}`);
    });

    this.animateCounter(80, 750, p => {
      const currPct = p >= 1 ? pct : Math.round(pct * p);
      this.displayedPercentage.set(`${currPct}%`);
    });

    this.animateCounter(80, 700, p => {
      const currXp = p >= 1 ? xp : Math.round(xp * p);
      this.displayedXp.set(`+${currXp} XP`);
    });

    // Trigger canvas-confetti showers strictly for students >= 70%
    this.triggerConfetti(pct, rank);

    // Initialize Lottie fireworks animation strictly for 100% Perfect Score celebration
    if (this.isFullCelebration()) {
      this.initLottieFireworks();
    }

    // Play celebration sound strictly for >= 70% (full fanfare at 100%, gentle chime for 70%-99%)
    if (pct >= 70) {
      this.playCelebrationSound(pct < 100);
    }
  }

  private initLottieFireworks(): void {
    if (!this.isBrowser) return;

    if (this.lottieAnim) {
      try {
        this.lottieAnim.destroy();
      } catch {}
      this.lottieAnim = null;
    }

    // Attempt to mount Lottie into container
    const tryMount = () => {
      const containerRef = this.lottieFireworksContainer();
      if (!containerRef?.nativeElement) return false;

      try {
        this.lottieAnim = lottie.loadAnimation({
          container: containerRef.nativeElement,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: CELEBRATION_FIREWORKS_DATA as any
        });
        return true;
      } catch (err) {
        console.warn('Lottie fireworks init error:', err);
        return false;
      }
    };

    if (!tryMount()) {
      const timer = setTimeout(() => {
        tryMount();
      }, 60);
      this.activeTimers.push(timer);
    }
  }

  private triggerConfetti(pct: number, _rank: 1 | 2 | 3 | null): void {
    if (!this.isBrowser) return;

    // Strictly NO confetti for scores < 70%
    if (pct < 70) return;

    try {
      if (pct === 100) {
        // Maximum intensity (100% Perfect Score): Full celebratory burst + dual side cannons
        confetti({
          particleCount: 160,
          spread: 100,
          origin: { y: 0.55 },
          colors: ['#ffe27a', '#ffd23f', '#e11d48', '#38bdf8', '#c084fc', '#34d399', '#ffffff'],
          zIndex: 2100
        });

        // Continuous celebratory cannons (3.5s duration)
        const end = Date.now() + 3500;
        const interval = setInterval(() => {
          if (Date.now() > end) {
            clearInterval(interval);
            return;
          }
          confetti({
            particleCount: 40,
            angle: 60,
            spread: 60,
            origin: { x: 0.05, y: 0.7 },
            colors: ['#ffe27a', '#ffd23f', '#c084fc', '#38bdf8'],
            zIndex: 2100
          });
          confetti({
            particleCount: 40,
            angle: 120,
            spread: 60,
            origin: { x: 0.95, y: 0.7 },
            colors: ['#ffe27a', '#ffd23f', '#fb7185', '#34d399'],
            zIndex: 2100
          });
        }, 280);
        this.activeIntervals.push(interval);
      } else {
        // Simplified celebration (70% - 99%): Single gentle celebratory burst without dual cannons
        confetti({
          particleCount: pct >= 85 ? 55 : 35,
          spread: pct >= 85 ? 70 : 55,
          origin: { y: 0.58 },
          colors: ['#ffe27a', '#d89a00', '#34d399', '#38bdf8', '#c084fc'],
          zIndex: 2100
        });
      }
    } catch (err) {
      console.warn('Canvas confetti error:', err);
    }
  }

  private playCelebrationSound(isSimplified = false): void {
    if (!this.isBrowser) return;

    if (isSimplified) {
      // Softer, simpler sparkle chime for 70%-99% celebration
      this.synthesizeGentleCelebrationChime();
      return;
    }

    try {
      // 1. Attempt HTML5 Audio element playback
      const audio = new Audio('assets/sounds/celebration.wav');
      audio.volume = 0.75;
      this.audioElem = audio;
      audio.play().catch(() => {
        // Autoplay or asset loading restricted: seamlessly use Web Audio API synthesizer
        this.synthesizeCelebrationFanfare();
      });
    } catch {
      this.synthesizeCelebrationFanfare();
    }
  }

  private synthesizeGentleCelebrationChime(): void {
    if (!this.isBrowser) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      const ctx = new AudioContextClass();
      this.audioCtx = ctx;
      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.14, now);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      masterGain.connect(ctx.destination);

      const notes = [523.25, 659.25, 783.99]; // Light C5 - E5 - G5 chime
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        const t = now + idx * 0.14;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        noteGain.gain.setValueAtTime(0.001, t);
        noteGain.gain.linearRampToValueAtTime(0.25, t + 0.03);
        noteGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    } catch {}
  }

  private synthesizeCelebrationFanfare(): void {
    if (!this.isBrowser) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      const ctx = new AudioContextClass();
      this.audioCtx = ctx;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.28, now);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
      masterGain.connect(ctx.destination);

      // C Major Triumph Fanfare Arpeggio
      // G4 -> C5 -> E5 -> G5 -> High C6 Chord
      const notes = [
        { t: 0.00, f: 392.00, d: 0.22 }, // G4
        { t: 0.22, f: 523.25, d: 0.22 }, // C5
        { t: 0.44, f: 659.25, d: 0.24 }, // E5
        { t: 0.68, f: 783.99, d: 1.80 }, // G5
        { t: 0.68, f: 1046.50, d: 1.80 } // High C6
      ];

      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();

        osc.type = 'triangle'; // Rich, brass-like tone without harshness
        osc.frequency.setValueAtTime(n.f, now + n.t);

        noteGain.gain.setValueAtTime(0.001, now + n.t);
        noteGain.gain.linearRampToValueAtTime(0.35, now + n.t + 0.04);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

        osc.connect(noteGain);
        noteGain.connect(masterGain);

        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.05);
      });

      // Celebratory Shimmer Bells (High frequency sparkling chimes)
      const chimes = [1318.5, 1567.98, 2093.0, 2637.0];
      chimes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        const startTime = now + 0.75 + idx * 0.14;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, startTime);

        chimeGain.gain.setValueAtTime(0.12, startTime);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.7);

        osc.connect(chimeGain);
        chimeGain.connect(masterGain);

        osc.start(startTime);
        osc.stop(startTime + 0.75);
      });
    } catch {}
  }

  private stopCelebrationSound(): void {
    if (this.audioElem) {
      try {
        this.audioElem.pause();
        this.audioElem.currentTime = 0;
      } catch {}
      this.audioElem = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close().catch(() => {});
      } catch {}
      this.audioCtx = null;
    }
  }

  private animateCounter(delayMs: number, durationMs: number, onTick: (progress: number) => void): void {
    if (!this.isBrowser) return;

    const startTimer = setTimeout(() => {
      const t0 = performance.now();
      const tick = () => {
        const elapsed = performance.now() - t0;
        const linear = Math.min(1, Math.max(0, elapsed / durationMs));
        // Quadratic ease in-out curve
        const eased = linear < 0.5 ? 2 * linear * linear : 1 - Math.pow(-2 * linear + 2, 2) / 2;
        onTick(eased);
        if (linear < 1) {
          const frameId = requestAnimationFrame(tick);
          this.activeAnimFrames.push(frameId);
        }
      };
      const initialFrame = requestAnimationFrame(tick);
      this.activeAnimFrames.push(initialFrame);
    }, delayMs);

    this.activeTimers.push(startTimer);
  }

  onClose(): void {
    this.clearAnimationState();
    this.closed.emit();
  }

  onBackdropClick(_event: MouseEvent): void {
    // Backdrop click dismisses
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
}
