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
import { CommonModule, DOCUMENT } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IGradeQuizItem } from '../../../../core/services/public-discovery.models';
import { BodyPortalHost } from '../../../utils/body-portal.util';
import { formatPublicAssessmentTypeLabel } from '../curriculum-selector-cards.models';

@Component({
  selector: 'app-curriculum-modals',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './curriculum-modals.component.html',
  styleUrl: './curriculum-modals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumModalsComponent implements OnDestroy {
  readonly langService = inject(LangService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  // Unit Syllabus Preview Modal
  readonly selectedUnitForPreview = input<any | null>(null);
  readonly unitLectures = input<readonly any[]>([]);
  readonly unitAssessments = input<readonly IGradeQuizItem[]>([]);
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
  readonly assessmentClicked = output<IGradeQuizItem>();
  readonly closeLockedModal = output<void>();
  readonly closeAuthGateModal = output<void>();
  readonly goToLogin = output<void>();
  readonly goToSignup = output<void>();

  private readonly unitPreviewOverlay = viewChild<ElementRef<HTMLElement>>('unitPreviewOverlay');
  private readonly lockedModalOverlay = viewChild<ElementRef<HTMLElement>>('lockedModalOverlay');
  private readonly authGateOverlay = viewChild<ElementRef<HTMLElement>>('authGateOverlay');

  private readonly portal = new BodyPortalHost();

  constructor() {
    // Teleport modals directly to document.body so parent sections with
    // contain:layout / content-visibility:auto / overflow:hidden never trap position:fixed.
    effect(() => {
      const overlays = [
        this.unitPreviewOverlay()?.nativeElement ?? null,
        this.lockedModalOverlay()?.nativeElement ?? null,
        this.authGateOverlay()?.nativeElement ?? null
      ];
      const anyOpen =
        !!this.selectedUnitForPreview() || this.showLockedContentModal() || this.showAuthGateModal();
      this.portal.sync(this.doc, this.platformId, overlays, anyOpen);
    });
  }

  ngOnDestroy(): void {
    this.portal.destroy(this.doc, this.platformId);
  }

  getAssessmentTypeLabel(type?: string): string {
    return formatPublicAssessmentTypeLabel(type, this.langService.isArabic());
  }
}
