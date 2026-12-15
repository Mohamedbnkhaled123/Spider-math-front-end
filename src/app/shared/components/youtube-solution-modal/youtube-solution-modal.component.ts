import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
  output,
  inject,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { MathFormulaComponent } from '../math-formula/math-formula.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  extractYoutubeVideoId,
  safeYoutubeEmbedUrl
} from '../../../core/utils/youtube-url.util';

export type YoutubeSolutionType = 'VIDEO' | 'POST';

export interface IResolvedYoutubeSolution {
  readonly rawUrl: string;
  readonly embedUrl: SafeResourceUrl | null;
  readonly type: YoutubeSolutionType;
  readonly title: string;
}

@Component({
  selector: 'app-youtube-solution-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './youtube-solution-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class YoutubeSolutionModalComponent {
  readonly langService = inject(LangService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly url = input<string | null>(null);
  readonly title = input<string | null>(null);
  readonly isOpen = input<boolean>(true);
  readonly autoplay = input<boolean>(true);
  readonly zLayerClass = input<string>('z-layer-modal');

  readonly closed = output<void>();

  readonly resolvedSolution = computed<IResolvedYoutubeSolution | null>(() => {
    if (!this.isOpen()) return null;
    const raw = this.url()?.trim();
    if (!raw) return null;

    const videoId = extractYoutubeVideoId(raw);
    const customTitle = this.title()?.trim();
    const isAr = this.langService.isArabic();

    if (videoId) {
      return {
        rawUrl: raw,
        embedUrl: safeYoutubeEmbedUrl(videoId, this.sanitizer, { autoplay: this.autoplay() }),
        type: 'VIDEO',
        title: customTitle || (isAr ? 'فيديو الحل النموذجي' : 'Video Solution')
      };
    }

    return {
      rawUrl: raw,
      embedUrl: null,
      type: 'POST',
      title: customTitle || (isAr ? 'منشور الحل النموذجي' : 'Solution Post')
    };
  });

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.resolvedSolution()) {
      this.close();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
