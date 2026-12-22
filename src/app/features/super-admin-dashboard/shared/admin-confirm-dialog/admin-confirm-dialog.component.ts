import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core';
import { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogTone
} from '../../../../shared/components/confirm-dialog/confirm-dialog.component';

export type AdminConfirmTone = ConfirmDialogTone;

/**
 * Thin declarative adapter over the unified `ConfirmDialogComponent`.
 */
@Component({
  selector: 'app-admin-confirm-dialog',
  standalone: true,
  imports: [ConfirmDialogComponent],
  templateUrl: './admin-confirm-dialog.component.html',
  styleUrl: './admin-confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminConfirmDialogComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('');
  readonly message = input<string>('');
  readonly warningText = input<string>('');
  readonly confirmLabel = input<string>('');
  readonly cancelLabel = input<string>('');
  readonly busyLabel = input<string>('');
  readonly isBusy = input<boolean>(false);
  readonly tone = input<AdminConfirmTone>('danger');
  readonly icon = input<AppIconName | null>(null);
  readonly confirmIcon = input<AppIconName | null>(null);
  readonly closeOnBackdrop = input<boolean>(true);
  readonly dialogTestId = input<string | null>(null);
  readonly confirmTestId = input<string | null>(null);
  readonly cancelTestId = input<string | null>(null);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  onEscapeKey(): void {
    if (this.isOpen() && !this.isBusy()) {
      this.cancelled.emit();
    }
  }

  onBackdropClick(): void {
    if (this.closeOnBackdrop() && !this.isBusy()) {
      this.cancelled.emit();
    }
  }

  onCancel(): void {
    if (!this.isBusy()) {
      this.cancelled.emit();
    }
  }

  onConfirm(): void {
    if (!this.isBusy()) {
      this.confirmed.emit();
    }
  }
}
