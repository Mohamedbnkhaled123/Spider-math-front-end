import {
  Component, ChangeDetectionStrategy, signal, computed, input, output,
  inject, ElementRef, OnInit, OnDestroy, PLATFORM_ID, viewChild, effect, untracked
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { LectureMediaService } from '../../../core/services/lecture-media.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { AppIconComponent } from '../app-icon/app-icon.component';
import { AntiTamperWatermarkComponent } from '../anti-tamper-watermark/anti-tamper-watermark.component';
import { PreventContextCopyDirective } from '../../directives/prevent-context-copy.directive';
import { ProgressiveBlurImgDirective } from '../../directives/progressive-blur-img.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { IPlaybackProgress, PlaybackRate, VideoQuality } from './protected-youtube-player.models';
import { ITamperEvent } from '../anti-tamper-watermark/anti-tamper-watermark.models';
import * as ytApi from './youtube-iframe-api.helper';
import {
  attachTimelineScrubDrag, computeScrubTargetSeconds, decodeWatchedChunksBitmap, formatVideoDuration,
  isDocumentInFullscreen, ISeekFeedbackState, PlayerOverlayGestureController,
  postLectureWatchHeartbeat, recordPlaybackChunks, setBodyOverflowLock, toggleContainerFullscreen,
  VideoWatchTracker, WATCH_CHUNK_SIZE_SEC, YOUTUBE_AVAILABLE_QUALITIES, YOUTUBE_AVAILABLE_SPEEDS
} from './video-watch-tracker.helper';

@Component({
  selector: 'app-protected-youtube-player',
  standalone: true,
  imports: [CommonModule, AppIconComponent, AntiTamperWatermarkComponent, PreventContextCopyDirective, ProgressiveBlurImgDirective],
  templateUrl: './protected-youtube-player.component.html',
  styleUrl: './protected-youtube-player.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProtectedYoutubePlayerComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly lectureMediaService = inject(LectureMediaService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);

  readonly lectureId = input<string>('hero-promo');
  readonly isPublicHeroPromo = input<boolean>(false);
  readonly isPreviewMode = input<boolean>(false);
  readonly encryptedVideoId = input<string>('');
  readonly videoDurationSec = input<number>(0);
  readonly resumePositionSec = input<number>(0);
  readonly completionThresholdPct = input<number>(85);
  readonly watermarkText = input<string>('');
  readonly initialWatchedChunksBitmap = input<string>('');

  readonly progressUpdated = output<IPlaybackProgress>();
  readonly chunkCompleted = output<number>();
  readonly thresholdReached = output<number>();
  readonly tamperAlert = output<string>();

  readonly availableSpeeds = YOUTUBE_AVAILABLE_SPEEDS;
  readonly availableQualities = YOUTUBE_AVAILABLE_QUALITIES;
  readonly playerContainer = viewChild<ElementRef<HTMLElement>>('playerContainer');
  readonly iframeMount = viewChild<ElementRef<HTMLElement>>('iframeMount');
  readonly scrubberTrack = viewChild<ElementRef<HTMLElement>>('scrubberTrack');

  readonly isPlaying = signal<boolean>(false);
  readonly hasStarted = signal<boolean>(false);
  readonly currentTimeSec = signal<number>(0);
  readonly duration = signal<number>(0);
  readonly volume = signal<number>(100);
  readonly isMuted = signal<boolean>(false);
  readonly playbackRate = signal<PlaybackRate>(1);
  readonly isSpeedMenuOpen = signal<boolean>(false);
  readonly selectedQuality = signal<VideoQuality>('auto');
  readonly actualQuality = signal<string>('');
  readonly isQualityMenuOpen = signal<boolean>(false);
  readonly isFullscreen = signal<boolean>(false);
  readonly isPseudoFullscreen = signal<boolean>(false);
  readonly isScrubbing = signal<boolean>(false);
  readonly showControls = signal<boolean>(true);
  readonly seekFeedback = signal<ISeekFeedbackState | null>(null);
  readonly thumbnailFallbackJpg = signal<boolean>(false);
  readonly isPromoActivated = signal<boolean>(false);
  readonly isCelebrationVisible = signal<boolean>(false);
  readonly xpAwarded = signal<boolean>(false);

  readonly qualityButtonLabel = computed(() =>
    ytApi.resolveQualityShortLabel(this.selectedQuality(), this.actualQuality(), this.availableQualities)
  );
  readonly isEffectiveFullscreen = computed(() => this.isFullscreen() || this.isPseudoFullscreen());
  readonly thumbnailUrl = computed(() =>
    ytApi.resolveYoutubePosterUrl(this.encryptedVideoId(), this.thumbnailFallbackJpg())
  );
  readonly publicPromoEmbedUrl = computed<SafeResourceUrl | null>(() => {
    if (!this.isPublicHeroPromo()) return null;
    const videoId = ytApi.resolveProtectedYoutubeVideoId(this.encryptedVideoId());
    if (!videoId) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1&controls=1&fs=1&color=white`
    );
  });
  readonly watchPercentage = computed(() => {
    const total = this.duration();
    return total <= 0 ? 0 : Math.min(100, Math.round((this.currentTimeSec() / total) * 100));
  });
  readonly progressPercentage = computed(() => {
    const dur = this.duration();
    return dur <= 0 ? 0 : Math.min(100, (this.currentTimeSec() / dur) * 100);
  });
  readonly hasHours = computed(() => this.duration() >= 3600);
  readonly formattedCurrentTime = computed(() =>
    formatVideoDuration(this.currentTimeSec(), this.hasHours())
  );
  readonly formattedDuration = computed(() => {
    const total = this.duration();
    return total <= 0 ? '--:--' : formatVideoDuration(total, this.hasHours());
  });

  private ytPlayer: any = null;
  private isPlayerReady = false;
  private isDestroyed = false;
  private pendingPlay = false;
  private readonly watchTracker = new VideoWatchTracker();
  private readonly overlayGestures = new PlayerOverlayGestureController();
  private readonly watchedChunks = new Set<number>();
  private lastTrackedLectureId: string | null = null;
  private lastPlaybackSampledSec: number | null = null;
  private completionHeartbeatDispatched = false;
  private detachScrubDrag: (() => void) | null = null;

  private readonly handleFullscreenChange = () => {
    if (isPlatformBrowser(this.platformId)) this.isFullscreen.set(isDocumentInFullscreen());
  };

  constructor() {
    effect(() => {
      const currentLectureId = this.lectureId();
      const prevLectureId = this.lastTrackedLectureId;
      if (prevLectureId !== currentLectureId) {
        if (prevLectureId && this.hasStarted() && this.watchedChunks.size > 0) {
          this.dispatchHeartbeat(undefined, prevLectureId);
        }
        this.lastTrackedLectureId = currentLectureId;
        this.watchedChunks.clear();
        this.lastPlaybackSampledSec = null;
        this.completionHeartbeatDispatched = false;
        this.isCelebrationVisible.set(false);
        this.hasStarted.set(false);
      }
      this.xpAwarded.set(false);
      this.currentTimeSec.set(this.resumePositionSec());
      if (this.videoDurationSec() > 0) this.duration.set(this.videoDurationSec());
    });

    effect(() => {
      const bitmap = this.initialWatchedChunksBitmap();
      if (!bitmap) return;
      for (const idx of decodeWatchedChunksBitmap(bitmap)) {
        this.watchedChunks.add(idx);
      }
    });

    effect(() => {
      const token = this.encryptedVideoId();
      this.thumbnailFallbackJpg.set(false);
      this.isPromoActivated.set(false);
      if (!isPlatformBrowser(this.platformId) || this.isPublicHeroPromo()) return;
      const newVideoId = ytApi.resolveProtectedYoutubeVideoId(token);
      if (!newVideoId) {
        if (this.ytPlayer) {
          untracked(() => this.pauseVideo());
        }
        return;
      }

      const mountEl = this.iframeMount()?.nativeElement;
      if (!this.ytPlayer && mountEl) {
        if ((window as any).YT?.Player) this.mountPlayer(mountEl, this.pendingPlay);
        else this.initYouTubeIframe(this.pendingPlay);
      } else if (this.ytPlayer && this.isPlayerReady && this.ytPlayer.cueVideoById) {
        this.ytPlayer.cueVideoById(newVideoId);
      }
    });
  }

  ngOnInit(): void {
    this.duration.set(this.videoDurationSec());
    this.currentTimeSec.set(this.resumePositionSec());
    if (isPlatformBrowser(this.platformId)) {
      document.addEventListener('fullscreenchange', this.handleFullscreenChange);
      document.addEventListener('webkitfullscreenchange', this.handleFullscreenChange);
      if (!this.isPublicHeroPromo()) {
        this.initYouTubeIframe(false);
      }
    }
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', this.handleFullscreenChange);
    }
    if (this.hasStarted()) this.dispatchHeartbeat();
    this.cleanup();
  }

  onThumbnailError(): void {
    if (!this.thumbnailFallbackJpg()) this.thumbnailFallbackJpg.set(true);
  }

  activatePublicPromo(): void {
    if (this.isPublicHeroPromo() && this.publicPromoEmbedUrl()) {
      this.isPromoActivated.set(true);
    }
  }

  togglePlay(): void {
    this.isSpeedMenuOpen.set(false);
    this.isQualityMenuOpen.set(false);
    if (!this.hasStarted()) this.hasStarted.set(true);

    if (!this.ytPlayer) {
      this.pendingPlay = true;
      const mountEl = this.iframeMount()?.nativeElement;
      if (mountEl) {
        if ((window as any).YT?.Player) this.mountPlayer(mountEl, true);
        else this.initYouTubeIframe(true);
      }
      return;
    }

    ytApi.executeYoutubePlayPauseCommand(this.ytPlayer, {
      isPlaying: this.isPlaying(),
      durationSec: this.duration(),
      currentTimeSec: this.currentTimeSec(),
      onResetToStart: () => this.currentTimeSec.set(0),
      onPendingPlayChanged: (pending) => { this.pendingPlay = pending; }
    });
  }

  pauseVideo(): void {
    this.pendingPlay = false;
    this.lastPlaybackSampledSec = null;
    this.ytPlayer?.pauseVideo?.();
    if (this.isPlaying()) {
      this.isPlaying.set(false);
    }
    this.watchTracker.stop();
  }

  seek(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement | null;
    if (target) this.applyScrubPosition(event.clientX, target, true);
  }

  onScrubberPointerDown(event: PointerEvent): void {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    const trackEl = this.scrubberTrack()?.nativeElement || (event.currentTarget as HTMLElement | null);
    if (!trackEl) return;

    event.preventDefault();
    event.stopPropagation();
    this.isScrubbing.set(true);
    this.lastPlaybackSampledSec = null;
    this.onMouseMove();
    this.applyScrubPosition(event.clientX, trackEl, true);

    if (!isPlatformBrowser(this.platformId)) return;
    this.detachScrubDrag?.();
    this.detachScrubDrag = attachTimelineScrubDrag(
      (clientX, commitSeek) => this.applyScrubPosition(clientX, trackEl, commitSeek),
      (clientX) => {
        this.applyScrubPosition(clientX, trackEl, true);
        this.isScrubbing.set(false);
        this.detachScrubDrag = null;
      }
    );
  }

  skipBy(deltaSec: number): void {
    if (!this.hasStarted()) {
      if (!this.ytPlayer) {
        this.togglePlay();
        return;
      }
      this.hasStarted.set(true);
    }
    const clampedTarget = ytApi.computeClampedSkipTarget(
      this.ytPlayer,
      this.currentTimeSec(),
      this.syncEffectiveDuration(),
      deltaSec
    );
    this.currentTimeSec.set(clampedTarget);
    this.lastPlaybackSampledSec = null;
    this.ytPlayer?.seekTo?.(clampedTarget, true);
    this.showControls.set(true);
    this.onMouseMove();
  }

  onShieldClick(event: MouseEvent): void {
    if (!this.hasStarted() || !this.isPlaying()) {
      this.togglePlay();
      return;
    }
    this.overlayGestures.handleShieldTap(event, {
      onDoubleTapSeek: (side, delta) => {
        this.skipBy(delta);
        this.showSeekFeedback(side, delta);
      },
      onSingleTapToggle: () => {
        this.isSpeedMenuOpen.set(false);
        this.isQualityMenuOpen.set(false);
        this.togglePlay();
      }
    });
  }

  onContainerKeyDown(event: KeyboardEvent): void {
    ytApi.handleYoutubeKeyboardShortcut(event, {
      onSeekRight: () => { this.skipBy(5); this.showSeekFeedback('right', 5); },
      onSeekLeft: () => { this.skipBy(-5); this.showSeekFeedback('left', -5); },
      onTogglePlay: () => this.togglePlay(),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onEscapePseudoFullscreen: () => { if (this.isPseudoFullscreen()) this.setPseudoFullscreen(false); }
    });
  }

  toggleSpeedMenu(event: Event): void {
    event.stopPropagation();
    this.isQualityMenuOpen.set(false);
    this.isSpeedMenuOpen.update((v) => !v);
    this.onMouseMove();
  }

  setSpeed(speed: PlaybackRate | number): void {
    this.playbackRate.set(speed as PlaybackRate);
    this.isSpeedMenuOpen.set(false);
    this.ytPlayer?.setPlaybackRate?.(speed);
    this.onMouseMove();
  }

  toggleQualityMenu(event: Event): void {
    event.stopPropagation();
    this.isSpeedMenuOpen.set(false);
    this.isQualityMenuOpen.update((v) => !v);
    this.onMouseMove();
  }

  setQuality(quality: VideoQuality): void {
    this.selectedQuality.set(quality);
    this.isQualityMenuOpen.set(false);
    ytApi.applyYoutubePlayerQuality(this.ytPlayer, quality, this.isPlaying(), this.encryptedVideoId(), this.currentTimeSec());
    this.onMouseMove();
  }

  toggleMute(): void {
    if (!this.ytPlayer) return;
    const nextMuted = !this.isMuted();
    if (nextMuted) this.ytPlayer.mute?.();
    else this.ytPlayer.unMute?.();
    this.isMuted.set(nextMuted);
  }

  onVolumeChange(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.volume.set(val);
    if (!this.ytPlayer?.setVolume) return;
    this.ytPlayer.setVolume(val);
    if (val === 0) this.isMuted.set(true);
    else if (this.isMuted()) this.isMuted.set(false);
  }

  toggleFullscreen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    toggleContainerFullscreen(this.playerContainer()?.nativeElement, {
      isPseudoFullscreen: () => this.isPseudoFullscreen(),
      setFullscreen: (active) => this.isFullscreen.set(active),
      enterPseudoFullscreen: () => this.setPseudoFullscreen(true),
      exitPseudoFullscreen: () => this.setPseudoFullscreen(false)
    });
  }

  onMouseMove(): void {
    this.showControls.set(true);
    this.overlayGestures.scheduleControlsAutoHide(
      () => this.isPlaying() && !this.isSpeedMenuOpen() && !this.isQualityMenuOpen() && !this.isScrubbing(),
      () => this.showControls.set(false)
    );
  }

  onTamperDetected(event: ITamperEvent): void {
    if (this.isPublicHeroPromo() || this.isPreviewMode()) return;
    if (this.ytPlayer) {
      this.ytPlayer.pauseVideo?.();
      this.isPlaying.set(false);
    }
    this.tamperAlert.emit(event.reason);
  }

  public dispatchHeartbeat(forceCompleted?: boolean, lectureIdOverride?: string): void {
    const targetLectureId = lectureIdOverride ?? this.lectureId();
    if (this.isPublicHeroPromo() || this.isPreviewMode() || !targetLectureId || !isPlatformBrowser(this.platformId)) return;
    const isCurrentLecture = targetLectureId === this.lectureId();
    const currentPlaybackSec = this.currentTimeSec();
    const isCompleted = forceCompleted ?? this.computeLocalChunkCoveragePct() >= this.completionThresholdPct();
    const watchedChunks = Array.from(this.watchedChunks).sort((a, b) => a - b);

    postLectureWatchHeartbeat(
      this.lectureMediaService, targetLectureId, currentPlaybackSec, isCompleted,
      (data) => {
        if (!isCurrentLecture || targetLectureId !== this.lectureId()) return;
        if (data.watchPercentage !== undefined) {
          this.progressUpdated.emit(
            ytApi.buildPlaybackProgressSnapshot(
              currentPlaybackSec, this.duration(), data.watchPercentage,
              this.completionThresholdPct(), data.isCompleted, data.watchedChunksCount ?? this.watchedChunks.size
            )
          );
        }
        if (data.xpJustAwarded && !this.xpAwarded()) this.triggerXpCelebration();
        else if (data.xpAwarded) this.xpAwarded.set(true);
        else if (data.isCompleted === false) this.completionHeartbeatDispatched = false;
      },
      watchedChunks,
      () => { if (isCurrentLecture && targetLectureId === this.lectureId()) this.completionHeartbeatDispatched = false; }
    );
  }

  private initYouTubeIframe(autoPlay = false): void {
    const mountEl = this.iframeMount()?.nativeElement;
    if (!mountEl || this.isDestroyed) return;
    ytApi.ensureYoutubeIframeApiReady(() => {
      if (!this.isDestroyed && !this.ytPlayer && mountEl.isConnected) {
        this.mountPlayer(mountEl, autoPlay || this.pendingPlay);
      }
    });
  }

  private mountPlayer(mountEl: HTMLElement, autoPlay = false): void {
    const videoId = ytApi.resolveProtectedYoutubeVideoId(this.encryptedVideoId());
    if (!videoId) return;
    if (this.ytPlayer) {
      try { this.ytPlayer.destroy?.(); } catch {}
      this.ytPlayer = null;
    }
    this.isPlayerReady = false;

    this.ytPlayer = ytApi.createProtectedYoutubePlayer({
      mountEl,
      videoId,
      autoPlay,
      onReady: (e: any) => {
        this.isPlayerReady = true;
        ytApi.applyYoutubeReadyDefaults(e.target, {
          initialVideoId: videoId,
          currentVideoToken: this.encryptedVideoId(),
          resumePositionSec: this.resumePositionSec(),
          playbackRate: this.playbackRate(),
          selectedQuality: this.selectedQuality(),
          fallbackCurrentSec: this.currentTimeSec(),
          shouldAutoPlay: autoPlay || this.pendingPlay,
          onQualityDetected: (q) => this.actualQuality.set(q),
          onAutoPlayStarted: () => { this.pendingPlay = false; this.hasStarted.set(true); },
          onDurationDetected: (dur) => this.duration.set(dur)
        });
      },
      onPlaybackQualityChange: (e: any) => {
        if (typeof e?.data === 'string' && e.data) this.actualQuality.set(e.data);
      },
      onStateChange: (e: any) =>
        ytApi.handleYoutubeStateChangeEvent(e, {
          currentDuration: () => this.duration(),
          playbackRate: () => this.playbackRate(),
          onDurationChanged: (dur) => this.duration.set(dur),
          onQualityDetected: (q) => this.actualQuality.set(q),
          onPlaying: () => {
            this.hasStarted.set(true);
            this.isPlaying.set(true);
            this.startTracking();
          },
          onPausedOrEnded: () => {
            if (this.ytPlayer && this.lastPlaybackSampledSec !== null && !this.isScrubbing()) {
              const endSec = Math.round(this.ytPlayer.getCurrentTime?.() || this.currentTimeSec());
              this.currentTimeSec.set(endSec);
              for (const idx of recordPlaybackChunks(this.watchedChunks, endSec, this.lastPlaybackSampledSec, this.playbackRate(), this.duration())) {
                this.chunkCompleted.emit(idx);
              }
            }
            this.lastPlaybackSampledSec = null;
            this.isPlaying.set(false);
            this.watchTracker.stop();
            this.dispatchHeartbeat();
          }
        })
    });
  }

  private startTracking(): void {
    this.watchTracker.start(
      () => {
        if (!this.ytPlayer || !this.isPlaying() || this.isScrubbing()) return;
        const currentSec = Math.round(this.ytPlayer.getCurrentTime?.() || 0);
        this.currentTimeSec.set(currentSec);
        const realDur = Math.round(this.ytPlayer.getDuration?.() || 0);
        if (realDur > 0 && Math.abs(this.duration() - realDur) > 2) this.duration.set(realDur);

        for (const idx of recordPlaybackChunks(this.watchedChunks, currentSec, this.lastPlaybackSampledSec, this.playbackRate(), this.duration())) {
          this.chunkCompleted.emit(idx);
        }
        this.lastPlaybackSampledSec = currentSec;

        const coveragePct = this.computeLocalChunkCoveragePct();
        this.progressUpdated.emit(
          ytApi.buildPlaybackProgressSnapshot(
            currentSec,
            this.duration(),
            coveragePct,
            this.completionThresholdPct(),
            undefined,
            this.watchedChunks.size
          )
        );
        if (
          this.duration() > 0 &&
          coveragePct >= this.completionThresholdPct() &&
          !this.xpAwarded() &&
          !this.completionHeartbeatDispatched
        ) {
          this.completionHeartbeatDispatched = true;
          this.dispatchHeartbeat(false);
        }
      },
      () => { if (this.isPlaying()) this.dispatchHeartbeat(); }
    );
  }

  private computeLocalChunkCoveragePct(): number {
    const dur = this.duration();
    if (dur <= 0) return 0;
    const totalChunks = Math.max(1, Math.ceil(dur / WATCH_CHUNK_SIZE_SEC));
    return Math.min(100, Math.round((this.watchedChunks.size / totalChunks) * 100));
  }

  private triggerXpCelebration(): void {
    if (this.isPublicHeroPromo() || this.isPreviewMode()) return;
    this.xpAwarded.set(true);
    this.isCelebrationVisible.set(true);
    this.thresholdReached.emit(50);
    this.overlayGestures.scheduleCelebrationHide(() => this.isCelebrationVisible.set(false));
  }

  private syncEffectiveDuration(): number {
    const resolved = ytApi.resolveEffectiveYoutubeDuration(this.ytPlayer, this.duration());
    if (resolved !== this.duration()) this.duration.set(resolved);
    return resolved;
  }

  private applyScrubPosition(clientX: number, trackEl: HTMLElement, commitSeek: boolean): void {
    const targetSec = computeScrubTargetSeconds(clientX, trackEl, this.syncEffectiveDuration());
    if (targetSec === null) return;
    this.currentTimeSec.set(targetSec);
    if (commitSeek) this.ytPlayer?.seekTo?.(targetSec, true);
  }

  private showSeekFeedback(side: 'left' | 'right', deltaSec: number): void {
    this.overlayGestures.triggerSeekFeedback(side, deltaSec, () => this.seekFeedback(), (s) => this.seekFeedback.set(s));
  }

  private setPseudoFullscreen(active: boolean): void {
    this.isPseudoFullscreen.set(active);
    if (isPlatformBrowser(this.platformId)) setBodyOverflowLock(active);
  }

  private cleanup(): void {
    this.watchTracker.stop();
    this.overlayGestures.clearAll();
    this.detachScrubDrag?.();
    this.detachScrubDrag = null;
    if (this.isPseudoFullscreen()) this.setPseudoFullscreen(false);
    this.ytPlayer?.destroy?.();
    this.ytPlayer = null;
  }
}
