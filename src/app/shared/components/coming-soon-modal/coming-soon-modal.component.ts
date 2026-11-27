import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  inject,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-coming-soon-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './coming-soon-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ComingSoonModalComponent {
  readonly langService = inject(LangService);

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

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen()) {
      this.close();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
