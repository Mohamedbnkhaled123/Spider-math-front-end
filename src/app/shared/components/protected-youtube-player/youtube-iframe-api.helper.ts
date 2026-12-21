import { extractYoutubeVideoId } from '../../../core/utils/youtube-url.util';
import {
  IPlaybackProgress,
  IVideoQualityOption,
  VideoQuality
} from './protected-youtube-player.models';

/**
 * Browser-safe YouTube IFrame API loader, privacy-enhanced player builder,
 * poster thumbnail resolver, and quality controller.
 */

export function resolveProtectedYoutubeVideoId(token?: string | null): string {
  return extractYoutubeVideoId(token) ?? '';
}

export function resolveYoutubePosterUrl(
  videoToken: string,
  useJpgFallback: boolean
): string | null {
  const videoId = resolveProtectedYoutubeVideoId(videoToken);
  if (!videoId) return null;
  if (videoId === 'AOtzdDq7vrI') {
    return '/assets/branding/hero-video-poster-v3.webp?v=4';
  }
  return useJpgFallback
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : `https://i.ytimg.com/vi_webp/${videoId}/hqdefault.webp`;
}

/**
 * Injects the official YouTube IFrame API script once and invokes `onReady` when `window.YT.Player` is available.
 */
export function ensureYoutubeIframeApiReady(onReady: () => void): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if ((window as any).YT?.Player) {
    onReady();
    return;
  }

  const existingScript = document.querySelector(
    'script[src="https://www.youtube.com/iframe_api"]'
  );
  if (!existingScript) {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    const firstScriptTag = document.getElementsByTagName('script')[0];
    if (firstScriptTag?.parentNode) {
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    } else {
      document.head.appendChild(tag);
    }
  }

  const prevCallback = (window as any).onYouTubeIframeAPIReady;
  (window as any).onYouTubeIframeAPIReady = () => {
    if (typeof prevCallback === 'function') prevCallback();
    onReady();
  };
}

export interface IProtectedYoutubeMountOptions {
  readonly mountEl: HTMLElement;
  readonly videoId: string;
  readonly autoPlay: boolean;
  readonly onReady: (event: any) => void;
  readonly onPlaybackQualityChange: (event: any) => void;
  readonly onStateChange: (event: any) => void;
}

/**
 * Instantiates a privacy-enhanced (`youtube-nocookie.com`) YouTube player with locked controls.
 */
export function createProtectedYoutubePlayer(options: IProtectedYoutubeMountOptions): any {
  const YT = (window as any).YT;
  if (!YT?.Player) return null;

  return new YT.Player(options.mountEl, {
    host: 'https://www.youtube-nocookie.com',
    videoId: options.videoId,
    playerVars: {
      autoplay: options.autoPlay ? 1 : 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      playsinline: 1,
      enablejsapi: 1,
      origin: window.location.origin
    },
    events: {
      onReady: options.onReady,
      onPlaybackQualityChange: options.onPlaybackQualityChange,
      onStateChange: options.onStateChange
    }
  });
}

export function applyYoutubePlayerQuality(
  ytPlayer: any,
  quality: VideoQuality,
  reloadIfPlaying: boolean,
  videoToken: string,
  fallbackCurrentSec: number
): void {
  if (!ytPlayer) return;
  const ytQuality = quality === 'auto' ? 'default' : quality;
  try {
    ytPlayer.setPlaybackQualityRange?.(ytQuality, ytQuality);
    ytPlayer.setPlaybackQuality?.(ytQuality);
    if (reloadIfPlaying && quality !== 'auto' && typeof ytPlayer.loadVideoById === 'function') {
      const videoId = resolveProtectedYoutubeVideoId(videoToken);
      if (videoId) {
        const currentSec = Math.max(
          0,
          Number(ytPlayer.getCurrentTime?.() || fallbackCurrentSec || 0)
        );
        ytPlayer.loadVideoById({
          videoId,
          startSeconds: currentSec,
          suggestedQuality: ytQuality
        });
      }
    }
  } catch {
    // Ignore YouTube API quality hints if player is not yet ready
  }
}

export function resolveEffectiveYoutubeDuration(ytPlayer: any, currentDuration: number): number {
  if (currentDuration > 0) return currentDuration;
  if (ytPlayer?.getDuration) {
    const liveDur = Math.round(Number(ytPlayer.getDuration()) || 0);
    if (liveDur > 0) return liveDur;
  }
  return currentDuration;
}

export function computeClampedSkipTarget(
  ytPlayer: any,
  fallbackCurrentSec: number,
  durationSec: number,
  deltaSec: number
): number {
  const playerSec = ytPlayer?.getCurrentTime ? Number(ytPlayer.getCurrentTime()) : NaN;
  const baseSec = Number.isFinite(playerSec) ? playerSec : fallbackCurrentSec;
  const rawTarget = Math.round(baseSec + deltaSec);
  return durationSec > 0 ? Math.max(0, Math.min(durationSec, rawTarget)) : Math.max(0, rawTarget);
}

export function applyYoutubeReadyDefaults(
  playerTarget: any,
  opts: {
    readonly initialVideoId: string;
    readonly currentVideoToken: string;
    readonly resumePositionSec: number;
    readonly playbackRate: number;
    readonly selectedQuality: VideoQuality;
    readonly fallbackCurrentSec: number;
    readonly shouldAutoPlay: boolean;
    readonly onQualityDetected: (q: string) => void;
    readonly onAutoPlayStarted: () => void;
    readonly onDurationDetected: (dur: number) => void;
  }
): void {
  const currentVideo = resolveProtectedYoutubeVideoId(opts.currentVideoToken);
  if (currentVideo && currentVideo !== opts.initialVideoId) {
    playerTarget.cueVideoById(currentVideo);
  }
  if (opts.resumePositionSec > 0) playerTarget.seekTo(opts.resumePositionSec, true);
  if (opts.playbackRate !== 1) playerTarget.setPlaybackRate?.(opts.playbackRate);
  const q = playerTarget.getPlaybackQuality?.();
  if (typeof q === 'string' && q) opts.onQualityDetected(q);
  if (opts.selectedQuality !== 'auto') {
    applyYoutubePlayerQuality(
      playerTarget,
      opts.selectedQuality,
      false,
      opts.currentVideoToken,
      opts.fallbackCurrentSec
    );
  }
  if (opts.shouldAutoPlay) {
    opts.onAutoPlayStarted();
    playerTarget.playVideo();
  }
  const dur = playerTarget.getDuration();
  if (dur > 0) opts.onDurationDetected(Math.round(dur));
}

export function resolveQualityShortLabel(
  selectedQuality: VideoQuality,
  actualQuality: string,
  options: ReadonlyArray<IVideoQualityOption>
): string {
  if (selectedQuality !== 'auto') {
    return options.find((q) => q.code === selectedQuality)?.shortLabel || 'HD';
  }
  return options.find((q) => q.code === actualQuality)?.shortLabel || 'Auto';
}

export function buildPlaybackProgressSnapshot(
  currentSec: number,
  durationSec: number,
  watchPercentage: number,
  thresholdPct: number,
  completedOverride?: boolean,
  watchedChunksCountOverride?: number
): IPlaybackProgress {
  return {
    currentPositionSec: currentSec,
    videoDurationSec: durationSec,
    watchPercentage,
    watchedChunksCount: watchedChunksCountOverride ?? Math.floor(currentSec / 5),
    isCompleted: Boolean(completedOverride) || watchPercentage >= thresholdPct
  };
}

export function executeYoutubePlayPauseCommand(
  ytPlayer: any,
  state: {
    readonly isPlaying: boolean;
    readonly durationSec: number;
    readonly currentTimeSec: number;
    readonly onResetToStart: () => void;
    readonly onPendingPlayChanged: (pending: boolean) => void;
  }
): void {
  if (state.isPlaying) {
    ytPlayer.pauseVideo?.();
    return;
  }
  if (state.durationSec > 0 && state.currentTimeSec >= state.durationSec) {
    ytPlayer.seekTo?.(0, true);
    state.onResetToStart();
  }
  if (typeof ytPlayer.playVideo === 'function') {
    state.onPendingPlayChanged(false);
    ytPlayer.playVideo();
  } else {
    state.onPendingPlayChanged(true);
  }
}

export function handleYoutubeStateChangeEvent(
  event: any,
  callbacks: {
    readonly currentDuration: () => number;
    readonly playbackRate: () => number;
    readonly onDurationChanged: (dur: number) => void;
    readonly onQualityDetected: (q: string) => void;
    readonly onPlaying: () => void;
    readonly onPausedOrEnded: () => void;
  }
): void {
  const dur = Math.round(event.target?.getDuration?.() || 0);
  if (dur > 0 && Math.abs(callbacks.currentDuration() - dur) > 1) {
    callbacks.onDurationChanged(dur);
  }
  if (event.data === 1) {
    if (callbacks.playbackRate() !== 1) event.target?.setPlaybackRate?.(callbacks.playbackRate());
    const liveQ = event.target?.getPlaybackQuality?.();
    if (typeof liveQ === 'string' && liveQ) callbacks.onQualityDetected(liveQ);
    callbacks.onPlaying();
  } else {
    callbacks.onPausedOrEnded();
  }
}

export function handleYoutubeKeyboardShortcut(
  event: KeyboardEvent,
  handlers: {
    readonly onSeekRight: () => void;
    readonly onSeekLeft: () => void;
    readonly onTogglePlay: () => void;
    readonly onToggleFullscreen: () => void;
    readonly onEscapePseudoFullscreen: () => void;
  }
): void {
  const tag = (event.target as HTMLElement)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (event.key === 'ArrowRight') {
    event.preventDefault();
    handlers.onSeekRight();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    handlers.onSeekLeft();
  } else if (event.key === ' ') {
    event.preventDefault();
    handlers.onTogglePlay();
  } else if (event.key === 'f' || event.key === 'F') {
    event.preventDefault();
    handlers.onToggleFullscreen();
  } else if (event.key === 'Escape') {
    handlers.onEscapePseudoFullscreen();
  }
}
