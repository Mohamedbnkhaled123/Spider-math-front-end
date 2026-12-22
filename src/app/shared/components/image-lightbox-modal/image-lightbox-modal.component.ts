import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { registerEscapeKeyHandler } from '../../utils/escape-key.util';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-image-lightbox-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './image-lightbox-modal.component.html',
  styleUrl: './image-lightbox-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ImageLightboxModalComponent {
  readonly langService = inject(LangService);

  readonly imageUrl = input<string | null>(null);
  readonly title = input<string | null>(null);
  readonly alt = input<string | null>(null);

  readonly closed = output<void>();

  readonly zoomLevel = signal<number>(1);
  readonly minZoom = 0.5;
  readonly maxZoom = 3;

  constructor() {
    registerEscapeKeyHandler(() => this.onEscapeKey());
    effect(() => {
      this.imageUrl();
      untracked(() => {
        this.zoomLevel.set(1);
      });
    });
  }
  onEscapeKey(): boolean {
    if (this.imageUrl()) {
      this.close();
      return true;
    }
    return false;
  }

  zoomIn(): void {
    this.zoomLevel.update((z) => Math.min(this.maxZoom, Math.round((z + 0.25) * 100) / 100));
  }

  zoomOut(): void {
    this.zoomLevel.update((z) => Math.max(this.minZoom, Math.round((z - 0.25) * 100) / 100));
  }

  resetZoom(): void {
    this.zoomLevel.set(1);
  }

  toggleQuickZoom(): void {
    this.zoomLevel.update((z) => (z > 1 ? 1 : 1.75));
  }

  close(): void {
    this.zoomLevel.set(1);
    this.closed.emit();
  }
}
