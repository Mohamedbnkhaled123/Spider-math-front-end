import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-curriculum-modals',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './curriculum-modals.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurriculumModalsComponent {
  readonly langService = inject(LangService);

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
}
