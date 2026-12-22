import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { registerEscapeKeyHandler } from '../../../utils/escape-key.util';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ThemeService } from '../../../../core/seo-theme-i18n/theme.service';
import { AdminUiTriggerService } from '../../../../core/services/admin-ui-trigger.service';
import type { IHeaderActivePortal } from '../header-auth-controls/header-auth-controls.component';

@Component({
  selector: 'app-header-mobile-drawer',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, AppIconComponent],
  templateUrl: './header-mobile-drawer.component.html',
  styleUrl: './header-mobile-drawer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderMobileDrawerComponent {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly themeService = inject(ThemeService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);

  readonly isOpen = input<boolean>(false);
  readonly headerUnreadCount = input<number>(0);
  readonly activePortal = input<IHeaderActivePortal | null>(null);

  readonly closed = output<void>();
  readonly toggleLanguageRequested = output<void>();
  readonly toggleThemeRequested = output<void>();
  readonly toggleNotificationsRequested = output<void>();
  readonly navigateSectionRequested = output<string>();
  readonly logoutRequested = output<void>();

  readonly isActiveStudent = computed(
    () =>
      this.authService.isAuthenticated() &&
      this.authService.isStudent() &&
      !this.authService.isPendingDeviceApproval()
  );
  constructor() {
    registerEscapeKeyHandler(() => this.onEscapePressed());
  }

  onEscapePressed(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  openStudentPromotion(): void {
    this.closed.emit();
    this.adminUiTrigger.requestStudentPromotion();
  }
}
