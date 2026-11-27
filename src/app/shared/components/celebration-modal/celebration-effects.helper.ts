import confetti from 'canvas-confetti';
import lottie, { AnimationItem } from 'lottie-web';
import { CELEBRATION_FIREWORKS_DATA } from './success-celebration.data';
import {
  closeAudioContextSafely,
  playCelebrationFanfareSfx,
  playGentleCelebrationChimeSfx
} from '../../../core/utils/web-audio-sfx.util';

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

const RIBBON_GRADIENTS: readonly string[] = [
  'linear-gradient(180deg, #ffe27a, #d89a00)',
  'linear-gradient(180deg, #34d399, #059669)',
  'linear-gradient(180deg, #38bdf8, #0284c7)',
  'linear-gradient(180deg, #c084fc, #7c3aed)',
  'linear-gradient(180deg, #fb7185, #e11d48)',
  'linear-gradient(180deg, #fb923c, #ea580c)',
  'linear-gradient(180deg, #67e8f9, #0891b2)',
  'linear-gradient(180deg, #fde047, #ca8a04)',
  'linear-gradient(180deg, #f472b6, #db2777)',
  'linear-gradient(180deg, #ffffff, #cbd5e1)'
];

/**
 * Generates falling ribbon items scaled strictly by celebration tier:
 * - < 70%: 0 ribbons (strictly zero celebration)
 * - 70% - 84%: 14 ribbons
 * - 85% - 99%: 24 ribbons
 * - 100%: 65 ribbons
 */
export function generateCelebrationRibbons(pct: number): RibbonItem[] {
  if (pct < 70) return [];
  const ribbonCount = pct === 100 ? 65 : pct >= 85 ? 24 : 14;
  const items: RibbonItem[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    items.push({
      id: i,
      left: `${Math.random() * 96 + 2}%`,
      width: `${(1.6 + Math.random() * 1.0).toFixed(2)}cqw`,
      height: `${(4.8 + Math.random() * 3.8).toFixed(2)}cqw`,
      background: RIBBON_GRADIENTS[i % RIBBON_GRADIENTS.length],
      duration: `${(3.2 + Math.random() * 3.2).toFixed(2)}s`,
      delay: `${(Math.random() * 4.2).toFixed(2)}s`,
      transform: `rotate(${Math.round(Math.random() * 180)}deg)`
    });
  }
  return items;
}

/**
 * Encapsulates browser-only celebration side effects:
 * timers, requestAnimationFrame counter easing, canvas-confetti cannons,
 * Lottie fireworks mounting, and HTML5/Web Audio SFX playback & teardown.
 */
export class CelebrationEffectsController {
  private lottieAnim: AnimationItem | null = null;
  private audioElem: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private activeTimers: ReturnType<typeof setTimeout>[] = [];
  private activeIntervals: ReturnType<typeof setInterval>[] = [];
  private activeAnimFrames: number[] = [];

  constructor(private readonly isBrowser: boolean) {}

  scheduleTimeout(fn: () => void, delayMs: number): void {
    const timer = setTimeout(fn, delayMs);
    this.activeTimers.push(timer);
  }

  animateCounter(delayMs: number, durationMs: number, onTick: (progress: number) => void): void {
    if (!this.isBrowser) return;

    const startTimer = setTimeout(() => {
      const t0 = performance.now();
      const tick = () => {
        const elapsed = performance.now() - t0;
        const linear = Math.min(1, Math.max(0, elapsed / durationMs));
        const eased =
          linear < 0.5 ? 2 * linear * linear : 1 - Math.pow(-2 * linear + 2, 2) / 2;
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

  mountLottieFireworks(getContainerEl: () => HTMLElement | undefined): void {
    if (!this.isBrowser) return;

    if (this.lottieAnim) {
      try {
        this.lottieAnim.destroy();
      } catch {}
      this.lottieAnim = null;
    }

    const tryMount = () => {
      const el = getContainerEl();
      if (!el) return false;
      try {
        this.lottieAnim = lottie.loadAnimation({
          container: el,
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
      this.scheduleTimeout(() => {
        tryMount();
      }, 60);
    }
  }

  triggerConfetti(pct: number): void {
    if (!this.isBrowser || pct < 70) return;

    try {
      if (pct === 100) {
        confetti({
          particleCount: 160,
          spread: 100,
          origin: { y: 0.55 },
          colors: ['#ffe27a', '#ffd23f', '#e11d48', '#38bdf8', '#c084fc', '#34d399', '#ffffff'],
          zIndex: 2100
        });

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

  playSound(isSimplified = false): void {
    if (!this.isBrowser) return;

    if (isSimplified) {
      this.audioCtx = playGentleCelebrationChimeSfx();
      return;
    }

    try {
      const audio = new Audio('assets/sounds/celebration.wav');
      audio.volume = 0.75;
      this.audioElem = audio;
      audio.play().catch(() => {
        if (this.audioElem === audio) {
          this.audioCtx = playCelebrationFanfareSfx();
        }
      });
    } catch {
      this.audioCtx = playCelebrationFanfareSfx();
    }
  }

  stopSound(): void {
    if (this.audioElem) {
      try {
        this.audioElem.pause();
        this.audioElem.currentTime = 0;
      } catch {}
      this.audioElem = null;
    }
    closeAudioContextSafely(this.audioCtx);
    this.audioCtx = null;
  }

  clearAll(): void {
    this.stopSound();
    this.activeTimers.forEach((t) => clearTimeout(t));
    this.activeTimers = [];
    this.activeIntervals.forEach((i) => clearInterval(i));
    this.activeIntervals = [];

    if (this.isBrowser) {
      this.activeAnimFrames.forEach((f) => cancelAnimationFrame(f));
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
  }
}
