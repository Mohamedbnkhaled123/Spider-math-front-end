import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  input,
  output,
  inject,
  ElementRef,
  OnInit,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
  effect
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';

import { AppIconComponent } from '../app-icon/app-icon.component';
import { AntiTamperWatermarkComponent } from '../anti-tamper-watermark/anti-tamper-watermark.component';
import { PreventContextCopyDirective } from '../../directives/prevent-context-copy.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  IPlaybackProgress,
  IPlaybackHeartbeatResponse,
  PlaybackRate,
  VideoQuality,
  IVideoQualityOption
} from './protected-youtube-player.models';
import { ITamperEvent } from '../anti-tamper-watermark/anti-tamper-watermark.models';

@Component({
  selector: 'app-protected-youtube-player',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    AntiTamperWatermarkComponent,
    PreventContextCopyDirective
  ],
  templateUrl: './protected-youtube-player.component.html',
  styleUrl: './protected-youtube-player.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProtectedYoutubePlayerComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);

  // Inputs
  readonly lectureId = input<string>('hero-promo');
  readonly isPublicHeroPromo = input<boolean>(false);
  readonly encryptedVideoId = input<string>(''); // Session video token or direct ID
  readonly videoDurationSec = input<number>(0); // 0 default until metadata loaded
  readonly resumePositionSec = input<number>(0);
  readonly completionThresholdPct = input<number>(85);
  readonly watermarkText = input<string>('');

  // Outputs
  readonly progressUpdated = output<IPlaybackProgress>();
  readonly chunkCompleted = output<number>();
  readonly thresholdReached = output<number>();
  readonly tamperAlert = output<string>();

  readonly availableSpeeds: PlaybackRate[] = [0.75, 1, 1.25, 1.5, 1.75, 2];
  readonly availableQualities: IVideoQualityOption[] = [
    { code: 'auto', labelAr: 'تلقائي', labelEn: 'Auto', shortLabel: 'Auto' },
    { code: 'hd1080', labelAr: '1080p HD', labelEn: '1080p HD', shortLabel: '1080p' },
    { code: 'hd720', labelAr: '720p HD', labelEn: '720p HD', shortLabel: '720p' },
    { code: 'large', labelAr: '480p', labelEn: '480p', shortLabel: '480p' },
    { code: 'medium', labelAr: '360p', labelEn: '360p', shortLabel: '360p' },
    { code: 'small', labelAr: '240p', labelEn: '240p', shortLabel: '240p' }
  ];

  // View Containers
  readonly playerContainer = viewChild<ElementRef<HTMLElement>>('playerContainer');
  readonly iframeMount = viewChild<ElementRef<HTMLElement>>('iframeMount');
  readonly scrubberTrack = viewChild<ElementRef<HTMLElement>>('scrubberTrack');

  // Playback Signals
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
  readonly qualityButtonLabel = computed<string>(() => {
    const sel = this.selectedQuality();
    if (sel !== 'auto') {
      return this.availableQualities.find((q) => q.code === sel)?.shortLabel || 'HD';
    }
    const actual = this.actualQuality();
    const mapped = this.availableQualities.find((q) => q.code === actual);
    return mapped ? mapped.shortLabel : 'Auto';
  });
  readonly isFullscreen = signal<boolean>(false);
  readonly isPseudoFullscreen = signal<boolean>(false);
  readonly isEffectiveFullscreen = computed<boolean>(() => this.isFullscreen() || this.isPseudoFullscreen());
  readonly isScrubbing = signal<boolean>(false);
  readonly showControls = signal<boolean>(true);
  readonly seekFeedback = signal<{ side: 'left' | 'right'; deltaSec: number } | null>(null);
  readonly thumbnailFallbackJpg = signal<boolean>(false);

  // Computed Thumbnail for Facade (with automatic .jpg fallback if .webp 404s)
  readonly thumbnailUrl = computed<string | null>(() => {
    const videoId = this.resolveVideoId(this.encryptedVideoId());
    if (!videoId) return null;
    if (videoId === 'AOtzdDq7vrI') {
      return '/assets/branding/hero-video-poster-v3.webp?v=4';
    }
    if (this.thumbnailFallbackJpg()) {
      return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    }
    return `https://i.ytimg.com/vi_webp/${videoId}/hqdefault.webp`;
  });

  // 85% Gamification Celebration Signals (Animation 4.4)
  readonly isCelebrationVisible = signal<boolean>(false);
  readonly xpAwarded = signal<boolean>(false);

  private ytPlayer: any = null;
  private isPlayerReady = false;
  private pendingPlay = false;
  private trackingInterval: ReturnType<typeof setInterval> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private hideControlsTimeout: ReturnType<typeof setTimeout> | null = null;
  private singleTapTimer: ReturnType<typeof setTimeout> | null = null;
  private seekFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private lastShieldTapTime = 0;
  private lastShieldTapSide: 'left' | 'right' | null = null;
  private lastDragSeekAt = 0;
  private activeScrubMoveListener: ((ev: PointerEvent) => void) | null = null;
  private activeScrubUpListener: ((ev: PointerEvent) => void) | null = null;

  // Computed Properties
  readonly watchPercentage = computed<number>(() => {
    const total = this.duration();
    if (total <= 0) return 0;
    return Math.min(100, Math.round((this.currentTimeSec() / total) * 100));
  });

  readonly progressPercentage = computed<number>(() => {
    const dur = this.duration();
    if (dur <= 0) return 0;
    return Math.min(100, (this.currentTimeSec() / dur) * 100);
  });

  readonly hasHours = computed<boolean>(() => this.duration() >= 3600);

  readonly formattedCurrentTime = computed<string>(() => {
    return this.formatTime(this.currentTimeSec(), this.hasHours());
  });

  readonly formattedDuration = computed<string>(() => {
    const total = this.duration();
    if (total <= 0) return '--:--';
    return this.formatTime(total, this.hasHours());
  });

  constructor() {
    effect(() => {
      const id = this.lectureId();
      this.xpAwarded.set(false);
      this.currentTimeSec.set(this.resumePositionSec());
      if (this.videoDurationSec() > 0) {
        this.duration.set(this.videoDurationSec());
      }
    });

    effect(() => {
      const token = this.encryptedVideoId();
      this.thumbnailFallbackJpg.set(false);
      if (!isPlatformBrowser(this.platformId)) return;
      const newVideoId = this.resolveVideoId(token);
      if (!newVideoId) return;

      const mountEl = this.iframeMount()?.nativeElement;
      if (!this.ytPlayer && mountEl) {
        if (window.YT && window.YT.Player) {
          this.mountPlayer(mountEl, this.pendingPlay);
        } else {
          this.initYouTubeIframe(this.pendingPlay);
        }
      } else if (this.ytPlayer && this.isPlayerReady) {
        if (this.ytPlayer.cueVideoById) {
          this.ytPlayer.cueVideoById(newVideoId);
        }
      }
    });
  }

  onThumbnailError(): void {
    if (!this.thumbnailFallbackJpg()) {
      this.thumbnailFallbackJpg.set(true);
    }
  }

  private readonly handleFullscreenChange = () => {
    if (isPlatformBrowser(this.platformId)) {
      this.isFullscreen.set(!!document.fullscreenElement);
    }
  };

  ngOnInit(): void {
    this.duration.set(this.videoDurationSec());
    this.currentTimeSec.set(this.resumePositionSec());

    if (isPlatformBrowser(this.platformId)) {
      document.addEventListener('fullscreenchange', this.handleFullscreenChange);
      // Pre-warm YouTube player on mount (About video is already @defer(on viewport))
      // so the very first user click triggers synchronous 1-click playback with sound.
      this.initYouTubeIframe(false);
    }
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    }
    this.dispatchHeartbeat();
    this.cleanup();
  }

  // =========================================================================
  // Playback Controls
  // =========================================================================
  togglePlay(): void {
    this.isSpeedMenuOpen.set(false);
    this.isQualityMenuOpen.set(false);

    if (!this.hasStarted()) {
      this.hasStarted.set(true);
    }

    if (!this.ytPlayer) {
      this.pendingPlay = true;
      const mountEl = this.iframeMount()?.nativeElement;
      if (mountEl) {
        if (window.YT && window.YT.Player) {
          this.mountPlayer(mountEl, true);
        } else {
          this.initYouTubeIframe(true);
        }
      }
      return;
    }

    if (this.isPlaying()) {
      this.ytPlayer.pauseVideo?.();
    } else {
      if (this.duration() > 0 && this.currentTimeSec() >= this.duration()) {
        this.ytPlayer.seekTo?.(0, true);
        this.currentTimeSec.set(0);
      }
      if (typeof this.ytPlayer.playVideo === 'function') {
        this.pendingPlay = false;
        this.ytPlayer.playVideo();
      } else {
        this.pendingPlay = true;
      }
    }
  }

  seek(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement | null;
    if (!target) return;
    this.updateScrubFromClientX(event.clientX, target, true);
  }

  onScrubberPointerDown(event: PointerEvent): void {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    const trackEl = this.scrubberTrack()?.nativeElement || (event.currentTarget as HTMLElement | null);
    if (!trackEl) return;

    event.preventDefault();
    event.stopPropagation();
    this.isScrubbing.set(true);
    this.onMouseMove();
    this.updateScrubFromClientX(event.clientX, trackEl, true);

    if (!isPlatformBrowser(this.platformId)) return;
    this.detachScrubListeners();

    const handleMove = (moveEvent: PointerEvent) => {
      const now = Date.now();
      const shouldCommit = now - this.lastDragSeekAt >= 120;
      if (shouldCommit) {
        this.lastDragSeekAt = now;
      }
      this.updateScrubFromClientX(moveEvent.clientX, trackEl, shouldCommit);
    };

    const handleUp = (upEvent: PointerEvent) => {
      this.updateScrubFromClientX(upEvent.clientX, trackEl, true);
      this.isScrubbing.set(false);
      this.detachScrubListeners();
    };

    this.activeScrubMoveListener = handleMove;
    this.activeScrubUpListener = handleUp;
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', handleUp);
    document.addEventListener('pointercancel', handleUp);
  }

  private detachScrubListeners(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.activeScrubMoveListener) {
      document.removeEventListener('pointermove', this.activeScrubMoveListener);
      this.activeScrubMoveListener = null;
    }
    if (this.activeScrubUpListener) {
      document.removeEventListener('pointerup', this.activeScrubUpListener);
      document.removeEventListener('pointercancel', this.activeScrubUpListener);
      this.activeScrubUpListener = null;
    }
  }

  private resolveEffectiveDuration(): number {
    let dur = this.duration();
    if (dur <= 0 && this.ytPlayer?.getDuration) {
      const liveDur = Math.round(Number(this.ytPlayer.getDuration()) || 0);
      if (liveDur > 0) {
        this.duration.set(liveDur);
        dur = liveDur;
      }
    }
    return dur;
  }

  private updateScrubFromClientX(clientX: number, trackEl: HTMLElement, commitPlayerSeek: boolean): void {
    const dur = this.resolveEffectiveDuration();
    if (dur <= 0) return;

    const rect = trackEl.getBoundingClientRect();
    if (rect.width <= 0) return;

    // Video timelines always run left-to-right (0 -> duration)
    const offset = clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, offset / rect.width));
    const targetSec = Math.round(ratio * dur);

    this.currentTimeSec.set(targetSec);
    if (commitPlayerSeek && this.ytPlayer?.seekTo) {
      this.ytPlayer.seekTo(targetSec, true);
    }
  }

  skipBy(deltaSec: number): void {
    if (!this.hasStarted()) {
      if (!this.ytPlayer) {
        this.togglePlay();
        return;
      }
      this.hasStarted.set(true);
    }
    const dur = this.resolveEffectiveDuration();
    const currentFromPlayer = this.ytPlayer?.getCurrentTime ? Number(this.ytPlayer.getCurrentTime()) : NaN;
    const baseSec = Number.isFinite(currentFromPlayer) ? currentFromPlayer : this.currentTimeSec();
    const rawTarget = Math.round(baseSec + deltaSec);
    const clampedTarget = dur > 0
      ? Math.max(0, Math.min(dur, rawTarget))
      : Math.max(0, rawTarget);

    this.currentTimeSec.set(clampedTarget);
    if (this.ytPlayer?.seekTo) {
      this.ytPlayer.seekTo(clampedTarget, true);
    }
    this.showControls.set(true);
    this.onMouseMove();
  }

  onShieldClick(event: MouseEvent): void {
    // Immediate synchronous 1-click play when not currently playing so browser
    // user-gesture activation is never lost to a setTimeout delay.
    if (!this.hasStarted() || !this.isPlaying()) {
      this.togglePlay();
      return;
    }

    const shieldEl = event.currentTarget as HTMLElement | null;
    let side: 'left' | 'right' = 'right';
    if (shieldEl) {
      const rect = shieldEl.getBoundingClientRect();
      if (rect.width > 0) {
        side = (event.clientX - rect.left) >= rect.width / 2 ? 'right' : 'left';
      }
    }

    const now = Date.now();
    const isRapidMultiTap = this.lastShieldTapSide === side && now - this.lastShieldTapTime < 300;
    this.lastShieldTapTime = now;
    this.lastShieldTapSide = side;

    if (isRapidMultiTap) {
      if (this.singleTapTimer) {
        clearTimeout(this.singleTapTimer);
        this.singleTapTimer = null;
      }
      const delta = side === 'right' ? 5 : -5;
      this.skipBy(delta);
      this.showSeekFeedbackIndicator(side, delta);
      return;
    }

    if (this.singleTapTimer) {
      clearTimeout(this.singleTapTimer);
    }
    this.singleTapTimer = setTimeout(() => {
      this.singleTapTimer = null;
      this.isSpeedMenuOpen.set(false);
      this.isQualityMenuOpen.set(false);
      this.togglePlay();
    }, 230);
  }

  private showSeekFeedbackIndicator(side: 'left' | 'right', deltaSec: number): void {
    const prev = this.seekFeedback();
    const cumulative = prev && prev.side === side ? prev.deltaSec + deltaSec : deltaSec;
    this.seekFeedback.set({ side, deltaSec: cumulative });
    if (this.seekFeedbackTimer) {
      clearTimeout(this.seekFeedbackTimer);
    }
    this.seekFeedbackTimer = setTimeout(() => {
      this.seekFeedback.set(null);
      this.seekFeedbackTimer = null;
    }, 650);
  }

  onContainerKeyDown(event: KeyboardEvent): void {
    const targetTag = (event.target as HTMLElement)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.skipBy(5);
      this.showSeekFeedbackIndicator('right', 5);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.skipBy(-5);
      this.showSeekFeedbackIndicator('left', -5);
    } else if (event.key === ' ') {
      event.preventDefault();
      this.togglePlay();
    } else if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      this.toggleFullscreen();
    } else if (event.key === 'Escape' && this.isPseudoFullscreen()) {
      this.exitPseudoFullscreen();
    }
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
    if (this.ytPlayer && this.ytPlayer.setPlaybackRate) {
      this.ytPlayer.setPlaybackRate(speed);
    }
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
    this.applyQualityToPlayer(quality, this.isPlaying());
    this.onMouseMove();
  }

  private applyQualityToPlayer(quality: VideoQuality, reloadIfPlaying: boolean): void {
    if (!this.ytPlayer) return;
    const ytQuality = quality === 'auto' ? 'default' : quality;
    try {
      this.ytPlayer.setPlaybackQualityRange?.(ytQuality, ytQuality);
      this.ytPlayer.setPlaybackQuality?.(ytQuality);
      if (reloadIfPlaying && quality !== 'auto' && typeof this.ytPlayer.loadVideoById === 'function') {
        const videoId = this.resolveVideoId(this.encryptedVideoId());
        if (videoId) {
          const currentSec = Math.max(0, Number(this.ytPlayer.getCurrentTime?.() || this.currentTimeSec() || 0));
          this.ytPlayer.loadVideoById({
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

  toggleMute(): void {
    if (!this.ytPlayer) return;
    if (this.isMuted()) {
      this.ytPlayer.unMute?.();
      this.isMuted.set(false);
    } else {
      this.ytPlayer.mute?.();
      this.isMuted.set(true);
    }
  }

  onVolumeChange(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.volume.set(val);
    if (this.ytPlayer && this.ytPlayer.setVolume) {
      this.ytPlayer.setVolume(val);
      if (val === 0) {
        this.isMuted.set(true);
      } else if (this.isMuted()) {
        this.isMuted.set(false);
      }
    }
  }

  toggleFullscreen(): void {
    const container = this.playerContainer()?.nativeElement as (HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | undefined;
    if (!container || !isPlatformBrowser(this.platformId)) return;

    const docAny = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    if (this.isPseudoFullscreen()) {
      this.exitPseudoFullscreen();
      return;
    }

    if (!document.fullscreenElement && !docAny.webkitFullscreenElement) {
      if (typeof container.requestFullscreen === 'function') {
        container.requestFullscreen().then(() => {
          this.isFullscreen.set(true);
        }).catch(() => {
          this.enterPseudoFullscreen();
        });
      } else if (typeof container.webkitRequestFullscreen === 'function') {
        try {
          const maybePromise = container.webkitRequestFullscreen();
          if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
            (maybePromise as Promise<void>).then(() => this.isFullscreen.set(true)).catch(() => this.enterPseudoFullscreen());
          } else {
            this.isFullscreen.set(true);
          }
        } catch {
          this.enterPseudoFullscreen();
        }
      } else {
        this.enterPseudoFullscreen();
      }
    } else {
      if (typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().then(() => {
          this.isFullscreen.set(false);
        }).catch(() => {});
      } else if (typeof docAny.webkitExitFullscreen === 'function') {
        try {
          docAny.webkitExitFullscreen();
        } catch {}
        this.isFullscreen.set(false);
      }
    }
  }

  private enterPseudoFullscreen(): void {
    this.isPseudoFullscreen.set(true);
    if (isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = 'hidden';
    }
  }

  private exitPseudoFullscreen(): void {
    this.isPseudoFullscreen.set(false);
    if (isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = '';
    }
  }

  onMouseMove(): void {
    this.showControls.set(true);
    if (this.hideControlsTimeout) {
      clearTimeout(this.hideControlsTimeout);
    }
    if (this.isPlaying() && !this.isSpeedMenuOpen() && !this.isQualityMenuOpen() && !this.isScrubbing()) {
      this.hideControlsTimeout = setTimeout(() => {
        if (!this.isSpeedMenuOpen() && !this.isQualityMenuOpen() && !this.isScrubbing()) {
          this.showControls.set(false);
        }
      }, 3500);
    }
  }

  onTamperDetected(event: ITamperEvent): void {
    if (this.isPublicHeroPromo()) return;
    // Defense in depth: Immediately pause video playback and signal security violation
    if (this.ytPlayer) {
      this.ytPlayer.pauseVideo?.();
      this.isPlaying.set(false);
    }
    this.tamperAlert.emit(event.reason);
  }

  // =========================================================================
  // YouTube IFrame API Initialization (Privacy-Enhanced youtube-nocookie.com)
  // =========================================================================
  private initYouTubeIframe(autoPlay: boolean = false): void {
    const mountEl = this.iframeMount()?.nativeElement;
    if (!mountEl) return;

    const onReady = () => {
      if (!this.ytPlayer) {
        this.mountPlayer(mountEl, autoPlay || this.pendingPlay);
      }
    };

    if (window.YT && window.YT.Player) {
      onReady();
    } else {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
      }

      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        onReady();
      };
    }
  }

  private mountPlayer(mountEl: HTMLElement, autoPlay: boolean = false): void {
    const videoId = this.resolveVideoId(this.encryptedVideoId());
    if (!videoId) {
      return;
    }

    if (this.ytPlayer) {
      try {
        this.ytPlayer.destroy?.();
      } catch {}
      this.ytPlayer = null;
    }
    this.isPlayerReady = false;

    this.ytPlayer = new window.YT.Player(mountEl, {
      host: 'https://www.youtube-nocookie.com',
      videoId,
      playerVars: {
        autoplay: autoPlay ? 1 : 0,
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
        onReady: (e: any) => {
          this.isPlayerReady = true;
          const currentVideo = this.resolveVideoId(this.encryptedVideoId());
          if (currentVideo && currentVideo !== videoId) {
            e.target.cueVideoById(currentVideo);
          }
          if (this.resumePositionSec() > 0) {
            e.target.seekTo(this.resumePositionSec(), true);
          }
          if (this.playbackRate() !== 1 && e.target.setPlaybackRate) {
            e.target.setPlaybackRate(this.playbackRate());
          }
          const initialQuality = e.target.getPlaybackQuality?.();
          if (typeof initialQuality === 'string' && initialQuality) {
            this.actualQuality.set(initialQuality);
          }
          if (this.selectedQuality() !== 'auto') {
            this.applyQualityToPlayer(this.selectedQuality(), false);
          }
          if (autoPlay || this.pendingPlay) {
            this.pendingPlay = false;
            this.hasStarted.set(true);
            e.target.playVideo();
          }
          const dur = e.target.getDuration();
          if (dur > 0) {
            const rounded = Math.round(dur);
            this.duration.set(rounded);
            this.syncRealDuration(rounded);
          }
        },
        onPlaybackQualityChange: (e: any) => {
          if (typeof e?.data === 'string' && e.data) {
            this.actualQuality.set(e.data);
          }
        },
        onStateChange: (e: any) => {
          // YT.PlayerState.PLAYING = 1, PAUSED = 2, ENDED = 0, BUFFERING = 3, CUED = 5
          const dur = Math.round(e.target?.getDuration?.() || 0);
          if (dur > 0 && Math.abs(this.duration() - dur) > 1) {
            this.duration.set(dur);
            this.syncRealDuration(dur);
          }

          if (e.data === 1) {
            this.hasStarted.set(true);
            if (this.playbackRate() !== 1 && e.target?.setPlaybackRate) {
              e.target.setPlaybackRate(this.playbackRate());
            }
            const liveQ = e.target?.getPlaybackQuality?.();
            if (typeof liveQ === 'string' && liveQ) {
              this.actualQuality.set(liveQ);
            }
            this.isPlaying.set(true);
            this.startTracking();
          } else {
            this.isPlaying.set(false);
            this.stopTracking();
            this.dispatchHeartbeat();
          }
        }
      }
    });
  }

  private syncRealDuration(durationSec: number): void {
    if (!this.lectureId() || durationSec <= 0) return;
    this.duration.set(durationSec);
  }

  private resolveVideoId(token: string): string {
    if (!token) return '';
    const clean = token.trim();
    if (clean.length === 11 && !clean.includes('/') && !clean.includes('?') && !clean.includes('.') && !clean.includes(':')) {
      return clean;
    }
    const match = clean.match(
      /(?:youtu\.be\/|(?:youtube|youtube-nocookie)\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
    );
    if (match && match[1]) {
      return match[1];
    }
    return '';
  }

  // =========================================================================
  // Lightweight Heartbeat & 85% XP Celebration (Animation 4.4)
  // =========================================================================
  private startTracking(): void {
    this.stopTracking();

    // 1-second interval for real-time player progress updates
    this.trackingInterval = setInterval(() => {
      if (!this.ytPlayer || !this.isPlaying() || this.isScrubbing()) return;

      const currentSec = Math.round(this.ytPlayer.getCurrentTime?.() || 0);
      this.currentTimeSec.set(currentSec);

      // Keep duration continuously synchronized with actual stream length
      const realDur = Math.round(this.ytPlayer.getDuration?.() || 0);
      if (realDur > 0 && Math.abs(this.duration() - realDur) > 2) {
        this.duration.set(realDur);
      }

      const pct = this.watchPercentage();
      this.progressUpdated.emit({
        currentPositionSec: currentSec,
        videoDurationSec: this.duration(),
        watchPercentage: pct,
        watchedChunksCount: Math.floor(currentSec / 5),
        isCompleted: pct >= this.completionThresholdPct()
      });

      // Animation 4.4: 85% Completion Celebration Trigger
      if (pct >= this.completionThresholdPct() && !this.xpAwarded()) {
        this.triggerXpCelebration();
      }
    }, 1000);

    // 60-second periodic heartbeat while playing
    this.heartbeatInterval = setInterval(() => {
      if (this.isPlaying()) {
        this.dispatchHeartbeat();
      }
    }, 60000);
  }

  private stopTracking(): void {
    if (this.trackingInterval) {
      clearInterval(this.trackingInterval);
      this.trackingInterval = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  public dispatchHeartbeat(forceCompleted?: boolean): void {
    if (this.isPublicHeroPromo() || !this.lectureId() || !isPlatformBrowser(this.platformId)) return;

    const currentPlaybackSec = this.currentTimeSec();
    const isCompleted = forceCompleted ?? (this.watchPercentage() >= this.completionThresholdPct());

    this.http.post<{ success: boolean; data: IPlaybackHeartbeatResponse }>(
      `/api/v1/lectures/${this.lectureId()}/watch-heartbeat`,
      {
        currentPlaybackSec,
        isCompleted
      }
    ).subscribe({
      next: res => {
        if (res.data) {
          if (res.data.watchPercentage !== undefined) {
            this.progressUpdated.emit({
              currentPositionSec: currentPlaybackSec,
              videoDurationSec: this.duration(),
              watchPercentage: res.data.watchPercentage,
              watchedChunksCount: Math.floor(currentPlaybackSec / 5),
              isCompleted: res.data.isCompleted || res.data.watchPercentage >= this.completionThresholdPct()
            });
          }
          if (res.data.xpAwarded && !this.xpAwarded()) {
            this.triggerXpCelebration();
          }
        }
      },
      error: () => {
        // Gracefully continue offline tracking
      }
    });
  }

  private triggerXpCelebration(): void {
    this.xpAwarded.set(true);
    this.isCelebrationVisible.set(true);
    this.thresholdReached.emit(50); // XP awarded

    // Trigger one-shot milestone completion to backend
    this.dispatchHeartbeat(true);

    // Dismiss floating pop badge after 5 seconds
    setTimeout(() => {
      this.isCelebrationVisible.set(false);
    }, 5000);
  }

  private formatTime(seconds: number, forceHours: boolean = false): string {
    if (!seconds || isNaN(seconds) || seconds < 0) {
      return forceHours ? '00:00:00' : '00:00';
    }
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (forceHours || hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  private cleanup(): void {
    this.stopTracking();
    this.detachScrubListeners();
    if (this.isPseudoFullscreen()) {
      this.exitPseudoFullscreen();
    }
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
    }
    if (this.ytPlayer && this.ytPlayer.destroy) {
      this.ytPlayer.destroy();
      this.ytPlayer = null;
    }
  }
}
