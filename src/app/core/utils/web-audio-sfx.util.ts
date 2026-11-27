/**
 * SSR-safe Web Audio API synthesizer utilities shared between Notifications and Celebration effects.
 * Gracefully degrades when AudioContext is unavailable or blocked by browser autoplay policy.
 */

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

/**
 * Plays a crisp two-tone chime for incoming notifications (F#5 -> A#5).
 * Returns the created AudioContext (or null if unsupported/blocked).
 */
export function playNotificationChimeSfx(): AudioContext | null {
  const ctx = createAudioContext();
  if (!ctx) return null;

  try {
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(739.99, now);
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.45);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(932.33, now + 0.1);
    gain2.gain.setValueAtTime(0.25, now + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.onended = () => closeAudioContextSafely(ctx);
    osc2.start(now + 0.1);
    osc2.stop(now + 0.7);

    return ctx;
  } catch {
    return null;
  }
}

/**
 * Plays a gentle ascending C5-E5-G5 sparkle chime (used for 70%-99% celebrations).
 */
export function playGentleCelebrationChimeSfx(): AudioContext | null {
  const ctx = createAudioContext();
  if (!ctx) return null;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.14, now);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    masterGain.connect(ctx.destination);

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const t = now + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      noteGain.gain.setValueAtTime(0.001, t);
      noteGain.gain.linearRampToValueAtTime(0.25, t + 0.03);
      noteGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });

    return ctx;
  } catch {
    return null;
  }
}

/**
 * Plays a C Major triumph fanfare arpeggio with high shimmer bells (used for 100% celebrations).
 */
export function playCelebrationFanfareSfx(): AudioContext | null {
  const ctx = createAudioContext();
  if (!ctx) return null;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.28, now);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
    masterGain.connect(ctx.destination);

    const notes = [
      { t: 0.0, f: 392.0, d: 0.22 },
      { t: 0.22, f: 523.25, d: 0.22 },
      { t: 0.44, f: 659.25, d: 0.24 },
      { t: 0.68, f: 783.99, d: 1.8 },
      { t: 0.68, f: 1046.5, d: 1.8 }
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      noteGain.gain.setValueAtTime(0.001, now + n.t);
      noteGain.gain.linearRampToValueAtTime(0.35, now + n.t + 0.04);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
    });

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

    return ctx;
  } catch {
    return null;
  }
}

/**
 * Safely closes an AudioContext without throwing if already closed.
 */
export function closeAudioContextSafely(ctx: AudioContext | null | undefined): void {
  if (!ctx) return;
  try {
    ctx.close().catch(() => {});
  } catch {
    // Ignore close errors
  }
}
