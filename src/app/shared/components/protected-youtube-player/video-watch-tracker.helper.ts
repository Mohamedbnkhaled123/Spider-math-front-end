import { HttpClient } from '@angular/common/http';
import {
  IPlaybackHeartbeatResponse,
  IVideoQualityOption,
  PlaybackRate
} from './protected-youtube-player.models';

export const YOUTUBE_AVAILABLE_SPEEDS: PlaybackRate[] = [0.75, 1, 1.25, 1.5, 1.75, 2];

/** 5-second chunk granularity matching backend watched_chunks_bitmap verification. */
export const WATCH_CHUNK_SIZE_SEC = 5;

/** 30-second heartbeat cadence strictly below the backend 45-second presence cache TTL. */
export const WATCH_HEARTBEAT_INTERVAL_MS = 30000;

export const YOUTUBE_AVAILABLE_QUALITIES: IVideoQualityOption[] = [
  { code: 'auto', labelAr: 'تلقائي', labelEn: 'Auto', shortLabel: 'Auto' },
  { code: 'hd1080', labelAr: '1080p HD', labelEn: '1080p HD', shortLabel: '1080p' },
  { code: 'hd720', labelAr: '720p HD', labelEn: '720p HD', shortLabel: '720p' },
  { code: 'large', labelAr: '480p', labelEn: '480p', shortLabel: '480p' },
  { code: 'medium', labelAr: '360p', labelEn: '360p', shortLabel: '360p' },
  { code: 'small', labelAr: '240p', labelEn: '240p', shortLabel: '240p' }
];

export function formatVideoDuration(seconds: number, forceHours = false): string {
  if (!seconds || isNaN(seconds) || seconds < 0) {
    return forceHours ? '00:00:00' : '00:00';
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (forceHours || hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function computeScrubTargetSeconds(
  clientX: number,
  trackEl: HTMLElement,
  durationSec: number
): number | null {
  if (durationSec <= 0) return null;
  const rect = trackEl.getBoundingClientRect();
  if (rect.width <= 0) return null;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  return Math.round(ratio * durationSec);
}

/**
 * Attaches global pointermove/pointerup/pointercancel drag listeners for timeline scrubbing
 * and returns a teardown function.
 */
export function attachTimelineScrubDrag(
  onMove: (clientX: number, commitSeek: boolean) => void,
  onEnd: (clientX: number) => void
): () => void {
  let lastCommitAt = 0;

  const handleMove = (ev: PointerEvent) => {
    const now = Date.now();
    const shouldCommit = now - lastCommitAt >= 120;
    if (shouldCommit) lastCommitAt = now;
    onMove(ev.clientX, shouldCommit);
  };

  const cleanup = () => {
    if (typeof document === 'undefined') return;
    document.removeEventListener('pointermove', handleMove);
    document.removeEventListener('pointerup', handleUp);
    document.removeEventListener('pointercancel', handleUp);
  };

  const handleUp = (ev: PointerEvent) => {
    onEnd(ev.clientX);
    cleanup();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', handleUp);
    document.addEventListener('pointercancel', handleUp);
  }

  return cleanup;
}

export function isDocumentInFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const docAny = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || docAny.webkitFullscreenElement);
}

export function setBodyOverflowLock(locked: boolean): void {
  if (typeof document !== 'undefined') {
    document.body.style.overflow = locked ? 'hidden' : '';
  }
}

/**
 * Cross-browser fullscreen toggle with automatic pseudo-fullscreen fallback (iOS Safari, WebViews).
 */
export function toggleContainerFullscreen(
  container: HTMLElement | undefined,
  callbacks: {
    readonly isPseudoFullscreen: () => boolean;
    readonly setFullscreen: (active: boolean) => void;
    readonly enterPseudoFullscreen: () => void;
    readonly exitPseudoFullscreen: () => void;
  }
): void {
  if (!container || typeof document === 'undefined') return;

  if (callbacks.isPseudoFullscreen()) {
    callbacks.exitPseudoFullscreen();
    return;
  }

  const containerAny = container as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  const docAny = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };

  if (!document.fullscreenElement && !docAny.webkitFullscreenElement) {
    if (typeof container.requestFullscreen === 'function') {
      container
        .requestFullscreen()
        .then(() => callbacks.setFullscreen(true))
        .catch(() => callbacks.enterPseudoFullscreen());
    } else if (typeof containerAny.webkitRequestFullscreen === 'function') {
      try {
        const maybePromise = containerAny.webkitRequestFullscreen();
        if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
          (maybePromise as Promise<void>)
            .then(() => callbacks.setFullscreen(true))
            .catch(() => callbacks.enterPseudoFullscreen());
        } else {
          callbacks.setFullscreen(true);
        }
      } catch {
        callbacks.enterPseudoFullscreen();
      }
    } else {
      callbacks.enterPseudoFullscreen();
    }
    return;
  }

  if (typeof document.exitFullscreen === 'function') {
    document
      .exitFullscreen()
      .then(() => callbacks.setFullscreen(false))
      .catch(() => {});
  } else if (typeof docAny.webkitExitFullscreen === 'function') {
    try {
      docAny.webkitExitFullscreen();
    } catch {}
    callbacks.setFullscreen(false);
  }
}

/**
 * Manages the 1-second progress polling interval and 30-second backend watch heartbeat loop
 * (aligned strictly below the backend 45-second real-time presence cache TTL).
 */
export class VideoWatchTracker {
  private trackingInterval: ReturnType<typeof setInterval> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;

  start(onSecondTick: () => void, onHeartbeatTick: () => void): void {
    this.stop();
    this.trackingInterval = setInterval(onSecondTick, 1000);
    this.heartbeatInterval = setInterval(onHeartbeatTick, WATCH_HEARTBEAT_INTERVAL_MS);
  }

  stop(): void {
    if (this.trackingInterval) {
      clearInterval(this.trackingInterval);
      this.trackingInterval = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }
}

export function decodeWatchedChunksBitmap(
  bitmap: string | null | undefined,
  maxChunks = 14400
): number[] {
  if (typeof bitmap !== 'string' || bitmap.length === 0 || maxChunks <= 0) return [];
  const limit = Math.min(bitmap.length, maxChunks);
  const indices: number[] = [];
  for (let i = 0; i < limit; i++) {
    if (bitmap.charCodeAt(i) === 49) indices.push(i);
  }
  return indices;
}

/**
 * Records the played 5-second chunk(s) into `watchedChunks`.
 * Bridges tiny timer-jitter gaps during continuous playback (e.g., 2x speed under throttled intervals)
 * while strictly ignoring seeks/skips larger than `ceil(playbackRate * 3.5)` seconds.
 */
export function recordPlaybackChunks(
  watchedChunks: Set<number>,
  currentSec: number,
  lastSampledSec: number | null,
  playbackRate: number,
  maxDurationSec: number
): number[] {
  const safeCurrent = Math.max(0, Math.floor(currentSec));
  const maxChunk = maxDurationSec > 0 ? Math.max(0, Math.ceil(maxDurationSec / WATCH_CHUNK_SIZE_SEC) - 1) : Number.POSITIVE_INFINITY;
  const maxContinuousGap = Math.max(4, Math.ceil((playbackRate || 1) * 3.5));
  const startSec =
    lastSampledSec !== null && safeCurrent > lastSampledSec && safeCurrent - lastSampledSec <= maxContinuousGap
      ? Math.max(0, Math.floor(lastSampledSec))
      : safeCurrent;

  const startChunk = Math.min(maxChunk, Math.floor(startSec / WATCH_CHUNK_SIZE_SEC));
  const endChunk = Math.min(maxChunk, Math.floor(safeCurrent / WATCH_CHUNK_SIZE_SEC));
  const added: number[] = [];
  for (let idx = startChunk; idx <= endChunk; idx++) {
    if (!watchedChunks.has(idx)) {
      watchedChunks.add(idx);
      added.push(idx);
    }
  }
  return added;
}

export function postLectureWatchHeartbeat(
  http: HttpClient,
  lectureId: string,
  currentPlaybackSec: number,
  isCompleted: boolean,
  onSuccess: (data: IPlaybackHeartbeatResponse) => void,
  watchedChunks?: number[],
  onError?: () => void
): void {
  const payload: {
    currentPlaybackSec: number;
    isCompleted: boolean;
    watchedChunks?: number[];
  } = { currentPlaybackSec, isCompleted };
  if (Array.isArray(watchedChunks) && watchedChunks.length > 0) {
    payload.watchedChunks = watchedChunks;
  }

  http
    .post<{ success: boolean; data: IPlaybackHeartbeatResponse }>(
      `/api/v1/lectures/${lectureId}/watch-heartbeat`,
      payload
    )
    .subscribe({
      next: (res) => {
        if (res?.data) onSuccess(res.data);
      },
      error: () => {
        onError?.();
      }
    });
}

export interface ISeekFeedbackState {
  readonly side: 'left' | 'right';
  readonly deltaSec: number;
}

/**
 * Coordinates shield tap/double-tap seek gestures, cumulative seek feedback banner,
 * and auto-hide control bar timeouts for `ProtectedYoutubePlayerComponent`.
 */
export class PlayerOverlayGestureController {
  private hideControlsTimeout: ReturnType<typeof setTimeout> | null = null;
  private singleTapTimer: ReturnType<typeof setTimeout> | null = null;
  private seekFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private celebrationHideTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTapTime = 0;
  private lastTapSide: 'left' | 'right' | null = null;

  handleShieldTap(
    event: MouseEvent,
    callbacks: {
      readonly onDoubleTapSeek: (side: 'left' | 'right', deltaSec: number) => void;
      readonly onSingleTapToggle: () => void;
    }
  ): void {
    const shieldEl = event.currentTarget as HTMLElement | null;
    let side: 'left' | 'right' = 'right';
    if (shieldEl) {
      const rect = shieldEl.getBoundingClientRect();
      if (rect.width > 0) side = event.clientX - rect.left >= rect.width / 2 ? 'right' : 'left';
    }

    const now = Date.now();
    const isRapidMultiTap = this.lastTapSide === side && now - this.lastTapTime < 300;
    this.lastTapTime = now;
    this.lastTapSide = side;

    if (isRapidMultiTap) {
      if (this.singleTapTimer) {
        clearTimeout(this.singleTapTimer);
        this.singleTapTimer = null;
      }
      callbacks.onDoubleTapSeek(side, side === 'right' ? 5 : -5);
      return;
    }

    if (this.singleTapTimer) clearTimeout(this.singleTapTimer);
    this.singleTapTimer = setTimeout(() => {
      this.singleTapTimer = null;
      callbacks.onSingleTapToggle();
    }, 230);
  }

  triggerSeekFeedback(
    side: 'left' | 'right',
    deltaSec: number,
    getCurrent: () => ISeekFeedbackState | null,
    setFeedback: (state: ISeekFeedbackState | null) => void
  ): void {
    const prev = getCurrent();
    const cumulative = prev && prev.side === side ? prev.deltaSec + deltaSec : deltaSec;
    setFeedback({ side, deltaSec: cumulative });
    if (this.seekFeedbackTimer) clearTimeout(this.seekFeedbackTimer);
    this.seekFeedbackTimer = setTimeout(() => {
      setFeedback(null);
      this.seekFeedbackTimer = null;
    }, 650);
  }

  scheduleControlsAutoHide(shouldAutoHide: () => boolean, onHide: () => void): void {
    if (this.hideControlsTimeout) clearTimeout(this.hideControlsTimeout);
    if (shouldAutoHide()) {
      this.hideControlsTimeout = setTimeout(() => {
        if (shouldAutoHide()) onHide();
      }, 3500);
    }
  }

  scheduleCelebrationHide(onHide: () => void, delayMs = 5000): void {
    if (this.celebrationHideTimer) clearTimeout(this.celebrationHideTimer);
    this.celebrationHideTimer = setTimeout(() => {
      onHide();
      this.celebrationHideTimer = null;
    }, delayMs);
  }

  clearAll(): void {
    if (this.singleTapTimer) {
      clearTimeout(this.singleTapTimer);
      this.singleTapTimer = null;
    }
    if (this.seekFeedbackTimer) {
      clearTimeout(this.seekFeedbackTimer);
      this.seekFeedbackTimer = null;
    }
    if (this.hideControlsTimeout) {
      clearTimeout(this.hideControlsTimeout);
      this.hideControlsTimeout = null;
    }
    if (this.celebrationHideTimer) {
      clearTimeout(this.celebrationHideTimer);
      this.celebrationHideTimer = null;
    }
  }
}
