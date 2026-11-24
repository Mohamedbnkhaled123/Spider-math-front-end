import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { AppIconComponent } from '../app-icon/app-icon.component';
import { AuthRoleModalComponent } from '../auth-role-modal/auth-role-modal.component';
import { ThemeService } from '../../../core/seo-theme-i18n/theme.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AuthService } from '../../../core/auth/auth.service';
import { AdminAccessPortalService } from '../../../core/auth/admin-access-portal.service';
import { RapidClickTracker } from '../../../core/utils/rapid-click-trigger.util';
import { SeoMetaService } from '../../../core/seo-theme-i18n/seo-meta.service';
import { NotificationsService } from '../../../core/services/notifications.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { INotificationItem } from '../../../core/services/notifications.models';
import { ClickOutsideDirective } from '../../directives/click-outside.directive';

@Component({
  selector: 'app-brand-header',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslocoPipe, AppIconComponent, AuthRoleModalComponent, ClickOutsideDirective],
  templateUrl: './brand-header.component.html',
  styleUrl: './brand-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BrandHeaderComponent implements OnInit, OnDestroy {
  readonly themeService = inject(ThemeService);
  readonly langService = inject(LangService);
  readonly authService = inject(AuthService);
  readonly notificationsService = inject(NotificationsService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly adminAccessPortal = inject(AdminAccessPortalService);
  private readonly seoMetaService = inject(SeoMetaService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly navLogoTracker = new RapidClickTracker(12);

  readonly isAuthModalOpen = signal<boolean>(false);
  readonly isMobileMenuOpen = signal<boolean>(false);
  readonly isCopiedToastVisible = signal<boolean>(false);

  // Dynamic Dashboard / Portal Route & Label
  readonly activePortal = computed(() => {
    const user = this.authService.currentUser();
    if (!user) return null;

    if (user.role === 'SUPER_ADMIN') {
      return {
        route: '/admin',
        label: this.langService.isArabic() ? 'لوحة التحكم' : 'Admin Dashboard'
      };
    }

    if (user.role === 'PARENT') {
      return {
        route: '/parent',
        label: this.langService.isArabic() ? 'لوحة التحكم' : 'Parent Dashboard'
      };
    }

    if (user.role === 'STUDENT') {
      if (this.authService.isPendingDeviceApproval()) {
        return {
          route: '/device-pending',
          label: this.langService.isArabic() ? 'اعتماد الجهاز' : 'Device Pending'
        };
      }
      return {
        route: '/student',
        label: this.langService.isArabic() ? 'لوحة التحكم' : 'Student Dashboard'
      };
    }

    return {
      route: '/',
      label: this.langService.isArabic() ? 'لوحة التحكم' : 'Dashboard'
    };
  });

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.notificationsService.fetchNotifications();
    }
  }

  ngOnDestroy(): void {
    this.navLogoTracker.reset();
  }

  onNavLogoClick(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.navLogoTracker.handleClick(
      event,
      () => {
        this.closeMobileMenu();
        this.adminAccessPortal.openDeveloperPortal();
      },
      () => {
        this.closeMobileMenu();
        const target = this.activePortal() ? this.activePortal()!.route : '/';
        this.router.navigateByUrl(target);
      }
    );
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleLanguage(): void {
    this.langService.toggleLanguage();
    const currentUrl = (this.router.url || '').split('#')[0];
    if (currentUrl === '' || currentUrl === '/' || currentUrl.startsWith('/?') || currentUrl.startsWith('/landing')) {
      this.seoMetaService.setDefaultPlatformSeo(this.langService.currentLang());
    }
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(v => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  openAuthModal(): void {
    this.isAuthModalOpen.set(true);
    this.closeMobileMenu();
  }

  toggleNotifications(): void {
    this.closeMobileMenu();
    this.notificationsService.toggleDropdown();
  }

  async enableBackgroundPush(): Promise<void> {
    await this.notificationsService.enableBackgroundPush();
  }

  async disableBackgroundPush(): Promise<void> {
    await this.notificationsService.disableBackgroundPush();
  }

  async sendTestPush(): Promise<void> {
    await this.notificationsService.sendTestPushNotification();
  }

  onNotificationClick(notif: INotificationItem): void {
    this.notificationsService.markAsRead(notif._id).subscribe();
    this.notificationsService.closeDropdown();
    if (notif.action_url) {
      if (notif.action_url === '/dashboard') {
        this.router.navigateByUrl(this.activePortal()?.route || '/student');
        return;
      }
      if (this.authService.isParent() && notif.action_url.startsWith('/student')) {
        this.router.navigateByUrl('/parent');
        return;
      }
      if (this.authService.isSuperAdmin() && notif.action_url.startsWith('/admin/')) {
        let tab: string | null = null;
        if (notif.action_url.includes('grading')) {
          tab = 'grading';
        } else if (notif.action_url.includes('device') || notif.action_url.includes('student')) {
          tab = 'students';
        } else if (notif.action_url.includes('lead')) {
          tab = 'leads_cms';
        }
        this.router.navigate(['/admin'], tab ? { queryParams: { tab } } : undefined);
        return;
      }
      this.router.navigateByUrl(notif.action_url);
    }
  }

  markAllRead(): void {
    this.notificationsService.markAllAsRead().subscribe();
  }

  toggleNotificationsEnabled(): void {
    this.notificationsService.toggleNotificationsEnabled();
  }

  dismissLiveToast(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.notificationsService.dismissToast();
  }

  onLiveToastClick(notif: INotificationItem): void {
    this.notificationsService.dismissToast();
    if (!notif.action_url || notif.alert_category === 'BATCH_SUMMARY') {
      this.notificationsService.isDropdownOpen.set(true);
      return;
    }
    this.onNotificationClick(notif);
  }

  copyHaCode(code: string, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    if (isPlatformBrowser(this.platformId) && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        this.isCopiedToastVisible.set(true);
        setTimeout(() => this.isCopiedToastVisible.set(false), 2500);
      });
    }
  }

  navigateToSection(sectionId: string): void {
    this.closeMobileMenu();
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.router.url === '/' || this.router.url.startsWith('/?')) {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    this.router.navigate(['/'], { fragment: sectionId });
  }

  async logout(): Promise<void> {
    this.closeMobileMenu();
    this.notificationsService.closeDropdown();

    const confirmed = await this.confirmDialogService.confirm({
      title: this.langService.isArabic() ? 'تسجيل الخروج' : 'Logout',
      message: this.langService.isArabic()
        ? 'تسجيل الخروج؟'
        : 'Log out?',
      confirmLabel: this.langService.isArabic() ? 'خروج' : 'Log Out',
      cancelLabel: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      isDestructive: true,
      icon: 'log-out'
    });

    if (confirmed) {
      await this.notificationsService.cleanupPushOnLogout();
      this.authService.clearSession('/');
    }
  }
}
