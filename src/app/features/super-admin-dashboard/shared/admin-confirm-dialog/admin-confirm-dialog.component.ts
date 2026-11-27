import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent, AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

export type AdminConfirmTone = 'danger' | 'warning' | 'primary' | 'success';

@Component({
  selector: 'app-admin-confirm-dialog',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './admin-confirm-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminConfirmDialogComponent {
  readonly langService = inject(LangService);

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

  readonly resolvedIcon = computed<AppIconName>(() => {
    const custom = this.icon();
    if (custom) return custom;
    switch (this.tone()) {
      case 'success':
        return 'check-circle';
      case 'warning':
        return 'alert-triangle';
      case 'primary':
        return 'alert-circle';
      default:
        return 'trash';
    }
  });

  readonly resolvedConfirmIcon = computed<AppIconName>(() => {
    const custom = this.confirmIcon();
    if (custom) return custom;
    switch (this.tone()) {
      case 'success':
        return 'check';
      case 'warning':
        return 'alert-triangle';
      case 'primary':
        return 'check';
      default:
        return 'trash';
    }
  });

  readonly iconBadgeClasses = computed<string>(() => {
    switch (this.tone()) {
      case 'success':
        return 'bg-emerald-500/10 text-emerald-500';
      case 'warning':
        return 'bg-amber-500/10 text-amber-500';
      case 'primary':
        return 'bg-brand-primary/10 text-brand-primary';
      default:
        return 'bg-rose-500/10 text-rose-500';
    }
  });

  readonly confirmButtonClasses = computed<string>(() => {
    switch (this.tone()) {
      case 'success':
        return 'bg-emerald-600 hover:bg-emerald-700 text-white';
      case 'warning':
        return 'bg-amber-600 hover:bg-amber-700 text-white';
      case 'primary':
        return 'bg-brand-primary hover:bg-brand-secondary text-white';
      default:
        return 'bg-rose-600 hover:bg-rose-700 text-white';
    }
  });

  @HostListener('document:keydown.escape')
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
