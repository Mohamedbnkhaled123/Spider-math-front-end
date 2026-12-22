import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-login-pending-approval-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './login-pending-approval-modal.component.html',
  styleUrl: './login-pending-approval-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginPendingApprovalModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);
  readonly studentCode = input<string | null>(null);
  readonly deviceUuid = input<string>('');
  readonly isCheckingApproval = input<boolean>(false);

  readonly checkNowRequested = output<void>();
  readonly closed = output<void>();
}
