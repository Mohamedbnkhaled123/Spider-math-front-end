import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  effect,
  input,
  output,
  inject,
  viewChild
} from '@angular/core';
import { registerEscapeKeyHandler } from '../../utils/escape-key.util';
import { CommonModule, DOCUMENT } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { BodyPortalHost } from '../../utils/body-portal.util';

@Component({
  selector: 'app-coming-soon-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './coming-soon-modal.component.html',
  styleUrl: './coming-soon-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ComingSoonModalComponent implements OnDestroy {
  readonly langService = inject(LangService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('');
  readonly toastMessage = input<string | null>(null);
  readonly badgeTextAr = input<string>('قيد الإعداد');
  readonly badgeTextEn = input<string>('Coming Soon');
  readonly descriptionAr = input<string>('المحتوى متاح قريباً.');
  readonly descriptionEn = input<string>('Available soon.');
  readonly confirmTextAr = input<string>('حسناً');
  readonly confirmTextEn = input<string>('Got it');

  readonly closed = output<void>();

  private readonly comingSoonOverlay = viewChild<ElementRef<HTMLElement>>('comingSoonOverlay');
  private readonly comingSoonToast = viewChild<ElementRef<HTMLElement>>('comingSoonToast');
  private readonly portal = new BodyPortalHost();

  constructor() {
    registerEscapeKeyHandler(() => this.onEscapeKey());
    // Teleport overlay & toast to document.body so parent sections with contain:layout
    // or content-visibility:auto (e.g. landing curricula) never trap or clip fixed centering.
    effect(() => {
      const elements = [
        this.comingSoonOverlay()?.nativeElement ?? null,
        this.comingSoonToast()?.nativeElement ?? null
      ];
      this.portal.sync(this.doc, this.platformId, elements, this.isOpen());
    });
  }

  ngOnDestroy(): void {
    this.portal.destroy(this.doc, this.platformId);
  }
  onEscapeKey(): void {
    if (this.isOpen()) {
      this.close();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
