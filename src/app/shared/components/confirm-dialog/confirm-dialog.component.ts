import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent, AppIconName } from '../app-icon/app-icon.component';
import { registerEscapeKeyHandler } from '../../utils/escape-key.util';
import { ConfirmDialogTone } from './confirm-dialog.models';

export type { ConfirmDialogTone } from './confirm-dialog.models';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConfirmDialogComponent {
  readonly confirmService = inject(ConfirmDialogService);
  readonly langService = inject(LangService);
  readonly dialogState = this.confirmService.state;

  // Declarative controlled-mode inputs (used when `controlled()` is true)
  readonly controlled = input<boolean>(false);
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('');
  readonly message = input<string>('');
  readonly warningText = input<string>('');
  readonly confirmLabel = input<string>('');
  readonly cancelLabel = input<string>('');
  readonly busyLabel = input<string>('');
  readonly hideCancel = input<boolean>(false);
  readonly isBusy = input<boolean>(false);
  readonly tone = input<ConfirmDialogTone>('danger');
  readonly icon = input<AppIconName | null>(null);
  readonly confirmIcon = input<AppIconName | null>(null);
  readonly closeOnBackdrop = input<boolean>(true);
  readonly dialogTestId = input<string | null>(null);
  readonly confirmTestId = input<string | null>(null);
  readonly cancelTestId = input<string | null>(null);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  readonly effectiveIsOpen = computed<boolean>(() =>
    this.controlled() ? this.isOpen() : this.dialogState().isOpen
  );

  readonly effectiveTitle = computed<string>(() =>
    this.controlled() ? this.title() : this.dialogState().config.title
  );

  readonly effectiveMessage = computed<string>(() =>
    this.controlled() ? this.message() : this.dialogState().config.message
  );

  readonly effectiveHideCancel = computed<boolean>(() =>
    this.controlled() ? this.hideCancel() : Boolean(this.dialogState().config.hideCancel)
  );

  readonly effectiveCancelLabel = computed<string>(() => {
    if (this.controlled()) {
      return this.cancelLabel() || (this.langService.isArabic() ? 'إلغاء' : 'Cancel');
    }
    return this.dialogState().config.cancelLabel || 'إلغاء';
  });

  readonly effectiveConfirmLabel = computed<string>(() => {
    if (this.controlled()) {
      return this.confirmLabel() || (this.langService.isArabic() ? 'تأكيد' : 'Confirm');
    }
    return this.dialogState().config.confirmLabel || 'تأكيد';
  });

  readonly resolvedIcon = computed<AppIconName>(() => {
    if (this.controlled()) {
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
    }
    const cfg = this.dialogState().config;
    if (cfg.icon) return cfg.icon as AppIconName;
    return cfg.isDestructive ? 'log-out' : 'alert-triangle';
  });

  readonly resolvedConfirmIcon = computed<AppIconName | null>(() => {
    if (!this.controlled()) return null;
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
    if (!this.controlled()) {
      return this.dialogState().config.isDestructive
        ? 'bg-rose-500/10 text-rose-500'
        : 'bg-brand-primary/10 text-brand-primary';
    }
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
    if (!this.controlled()) {
      return this.dialogState().config.isDestructive
        ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md'
        : 'btn-gold-metallic text-slate-950 shadow-md shadow-gold-glow';
    }
    switch (this.tone()) {
      case 'success':
        return 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm';
      case 'warning':
        return 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm';
      case 'primary':
        return 'bg-brand-primary hover:bg-brand-secondary text-white shadow-sm';
      default:
        return 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm';
    }
  });

  constructor() {
    registerEscapeKeyHandler(() => this.onEscape());
  }

  onEscape(): boolean {
    if (!this.effectiveIsOpen()) return false;
    if (!this.isBusy()) {
      this.cancel();
    }
    return true;
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return;
    if (this.controlled() && (!this.closeOnBackdrop() || this.isBusy())) return;
    this.cancel();
  }

  confirm(): void {
    if (this.isBusy()) return;
    if (this.controlled()) {
      this.confirmed.emit();
    } else {
      this.confirmService.handleConfirm();
    }
  }

  cancel(): void {
    if (this.isBusy()) return;
    if (this.controlled()) {
      this.cancelled.emit();
    } else {
      this.confirmService.handleCancel();
    }
  }

  getIconName(): AppIconName {
    return this.resolvedIcon();
  }
}
