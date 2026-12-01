import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  effect,
  inject,
  input,
  output,
  viewChild
} from '@angular/core';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-curriculum-modals',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './curriculum-modals.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumModalsComponent implements OnDestroy {
  readonly langService = inject(LangService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  // Unit Syllabus Preview Modal
  readonly selectedUnitForPreview = input<any | null>(null);
  readonly unitLectures = input<readonly any[]>([]);
  readonly isLoadingUnitContents = input<boolean>(false);

  // Locked Content WhatsApp Modal
  readonly showLockedContentModal = input<boolean>(false);
  readonly lockedContentTitle = input<string>('');
  readonly whatsappSubscriptionUrl = input<string>('');

  // Auth Gate Modal
  readonly showAuthGateModal = input<boolean>(false);
  readonly authGateActionMessage = input<string>('');

  readonly closeUnitPreview = output<void>();
  readonly lectureClicked = output<any>();
  readonly closeLockedModal = output<void>();
  readonly closeAuthGateModal = output<void>();
  readonly goToLogin = output<void>();
  readonly goToSignup = output<void>();

  private readonly unitPreviewOverlay = viewChild<ElementRef<HTMLElement>>('unitPreviewOverlay');
  private readonly lockedModalOverlay = viewChild<ElementRef<HTMLElement>>('lockedModalOverlay');
  private readonly authGateOverlay = viewChild<ElementRef<HTMLElement>>('authGateOverlay');

  private readonly attachedOverlays = new Set<HTMLElement>();
  private isScrollLocked = false;
  private previousBodyOverflow = '';

  constructor() {
    // Teleport modals directly to document.body so parent sections with
    // contain:layout / content-visibility:auto / overflow:hidden never trap position:fixed.
    effect(() => {
      const overlays = [
        this.unitPreviewOverlay()?.nativeElement ?? null,
        this.lockedModalOverlay()?.nativeElement ?? null,
        this.authGateOverlay()?.nativeElement ?? null
      ];
      if (!isPlatformBrowser(this.platformId)) return;

      for (const el of overlays) {
        if (el && el.parentNode !== this.doc.body) {
          this.doc.body.appendChild(el);
          this.attachedOverlays.add(el);
        }
      }

      const anyOpen =
        !!this.selectedUnitForPreview() || this.showLockedContentModal() || this.showAuthGateModal();
      this.setBodyScrollLock(anyOpen);
    });
  }

  ngOnDestroy(): void {
    this.setBodyScrollLock(false);
    if (!isPlatformBrowser(this.platformId)) return;
    for (const el of this.attachedOverlays) {
      if (el.parentNode === this.doc.body) {
        this.doc.body.removeChild(el);
      }
    }
    this.attachedOverlays.clear();
  }

  private setBodyScrollLock(locked: boolean): void {
    if (!isPlatformBrowser(this.platformId) || this.isScrollLocked === locked) return;
    if (locked) {
      this.previousBodyOverflow = this.doc.body.style.overflow;
      this.doc.body.style.overflow = 'hidden';
      this.isScrollLocked = true;
    } else {
      this.doc.body.style.overflow = this.previousBodyOverflow;
      this.isScrollLocked = false;
    }
  }
}
