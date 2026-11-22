import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTransloco } from '@jsverse/transloco';

import { BrandHeaderComponent } from './brand-header.component';
import { TranslocoHttpLoader } from '../../../core/seo-theme-i18n/transloco-loader';
import { AdminAccessPortalService } from '../../../core/auth/admin-access-portal.service';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationsService } from '../../../core/services/notifications.service';

describe('BrandHeaderComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BrandHeaderComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: ['en', 'ar'],
            defaultLang: 'en',
            fallbackLang: 'en'
          },
          loader: TranslocoHttpLoader
        })
      ]
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(AuthService).currentUser.set(null);
    TestBed.inject(NotificationsService).ngOnDestroy();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should create the brand header component', () => {
    const fixture = TestBed.createComponent(BrandHeaderComponent);
    const component = fixture.componentInstance;
    expect(component).toBeTruthy();
  });

  it('should toggle theme when toggleTheme is clicked', () => {
    const fixture = TestBed.createComponent(BrandHeaderComponent);
    const component = fixture.componentInstance;
    const initialTheme = component.themeService.currentTheme();
    component.toggleTheme();
    expect(component.themeService.currentTheme()).not.toEqual(initialTheme);
  });

  describe('Navbar Visibility, Layering & Dropdowns Contract', () => {
    it('should have sticky top positioning and z-layer-header on the main header element', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      fixture.detectChanges();
      const headerEl: HTMLElement | null = fixture.nativeElement.querySelector('header');
      expect(headerEl).toBeTruthy();
      expect(headerEl?.classList.contains('sticky')).toBeTrue();
      expect(headerEl?.classList.contains('top-0')).toBeTrue();
      expect(headerEl?.classList.contains('z-layer-header')).toBeTrue();
    });

    it('should assign z-layer-header-dropdown to the mobile drawer when opened', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      component.isMobileMenuOpen.set(true);
      fixture.detectChanges();

      const mobileDrawer: HTMLElement | null = fixture.nativeElement.querySelector('.drawer-smooth-05');
      expect(mobileDrawer).toBeTruthy();
      expect(mobileDrawer?.classList.contains('z-layer-header-dropdown')).toBeTrue();
    });

    it('should assign z-layer-header-dropdown to notifications dropdown when opened', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      component.notificationsService.isDropdownOpen.set(true);
      fixture.detectChanges();

      const notifDropdown: HTMLElement | null = fixture.nativeElement.querySelector('.notifications-dropdown');
      expect(notifDropdown).toBeTruthy();
      expect(notifDropdown?.classList.contains('z-layer-header-dropdown')).toBeTrue();
    });

    it('should keep header visible when auth modal or simulation modal is opened', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      component.openAuthModal();
      fixture.detectChanges();

      expect(component.isAuthModalOpen()).toBeTrue();
      const headerEl: HTMLElement | null = fixture.nativeElement.querySelector('header');
      expect(headerEl).toBeTruthy();
      expect(headerEl?.classList.contains('z-layer-header')).toBeTrue();
    });
  });

  describe('Zero-Emoji Compliance', () => {
    it('should contain zero Unicode emojis in the rendered template', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      fixture.detectChanges();
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
    });
  });

  describe('Secret Developer Portal Trigger & Logo Branding', () => {
    it('should render the English hero mascot logo image', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      fixture.detectChanges();
      const logoImg: HTMLImageElement | null = fixture.nativeElement.querySelector('a img');
      expect(logoImg).toBeTruthy();
      expect(logoImg?.getAttribute('src')).toContain('/assets/branding/spider-mascot-hero-book-v3.webp?v=12');
    });

    it('should open developer portal after 12 rapid clicks on navbar logo', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      const portal = TestBed.inject(AdminAccessPortalService);
      portal.close();
      fixture.detectChanges();

      const event = { preventDefault: jasmine.createSpy('preventDefault'), stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
      for (let i = 0; i < 11; i++) {
        component.onNavLogoClick(event);
        expect(portal.isOpen()).toBeFalse();
      }
      component.onNavLogoClick(event);
      expect(portal.isOpen()).toBeTrue();
      expect(portal.portalMode()).toBe('developer');
    });
  });

  describe('Default-Enabled Notifications Without Login Prompt', () => {
    it('should have live notifications enabled by default and never render the Allow / Do not allow permission banner', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;

      spyOn(component.authService, 'isAuthenticated').and.returnValue(true);
      component.notificationsService.permissionStatus.set('default');
      fixture.detectChanges();

      expect(component.notificationsService.notificationsEnabled()).toBeTrue();
      expect(component.notificationsService.isPromptDismissed()).toBeTrue();

      const headerText = (fixture.nativeElement as HTMLElement).textContent || '';
      expect(headerText).not.toContain('السماح');
      expect(headerText).not.toContain("Don't allow");
    });

    it('should toggle live alerts preference and display live in-app notification toast without browser permission', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      fixture.detectChanges();

      component.notificationsService.activeToastNotification.set({
        _id: 'notif_live_1',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'تم تصحيح الواجب',
        title_en: 'Homework Graded',
        body_ar: 'تم رصد درجتك وملاحظات المعلمة.',
        body_en: 'Your score and teacher feedback are ready.',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      });
      fixture.detectChanges();

      const toast = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="live-notif-toast"]');
      expect(toast).toBeTruthy();

      component.dismissLiveToast();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="live-notif-toast"]')).toBeNull();

      component.toggleNotificationsEnabled();
      expect(component.notificationsService.notificationsEnabled()).toBeFalse();
      component.toggleNotificationsEnabled();
      expect(component.notificationsService.notificationsEnabled()).toBeTrue();
    });

    it('should redirect parent users from /student routes to /parent when clicking notifications (R1 defense-in-depth)', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      const router = TestBed.inject(Router);
      const routerSpy = spyOn(router, 'navigateByUrl');

      // 1. Parent role receives student link
      component.authService.currentUser.set({
        _id: 'p_test',
        role: 'PARENT',
        full_name: 'Parent User',
        email: 'parent@test.com'
      });
      component.onNotificationClick({
        _id: 'n_parent_test',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'تم تصحيح الواجب',
        title_en: 'Homework Graded',
        body_ar: 'الدرجة 20/20',
        body_en: 'Score 20/20',
        action_url: '/student/submissions/sub_456/feedback',
        is_read: false,
        created_at: new Date().toISOString()
      });

      expect(routerSpy).toHaveBeenCalledWith('/parent');

      // 2. Student role receives student link
      component.authService.currentUser.set({
        _id: 's_test',
        role: 'STUDENT',
        full_name: 'Student User',
        email: 'student@test.com'
      });
      component.onNotificationClick({
        _id: 'n_student_test',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'تم تصحيح الواجب',
        title_en: 'Homework Graded',
        body_ar: 'الدرجة 20/20',
        body_en: 'Score 20/20',
        action_url: '/student/submissions/sub_456/feedback',
        is_read: false,
        created_at: new Date().toISOString()
      });

      expect(routerSpy).toHaveBeenCalledWith('/student/submissions/sub_456/feedback');
    });

    it('should open notification dropdown when clicking a summary toast or notification without action_url (R4)', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;

      expect(component.notificationsService.isDropdownOpen()).toBeFalse();

      const summaryNotif = {
        _id: 'summary_toast_test',
        alert_category: 'BATCH_SUMMARY',
        title_ar: 'لديك 4 إشعارات جديدة',
        title_en: 'You have 4 new notifications',
        body_ar: 'تنبيهات جديدة',
        body_en: 'New alerts',
        action_url: null,
        is_read: false,
        created_at: new Date().toISOString()
      };

      component.onLiveToastClick(summaryNotif);

      expect(component.notificationsService.isDropdownOpen()).toBeTrue();
      expect(component.notificationsService.activeToastNotification()).toBeNull();
    });

    it('should navigate super admin to /admin with tab queryParam when clicking /admin/* notification (R2)', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;
      const router = TestBed.inject(Router);
      const navigateSpy = spyOn(router, 'navigate');

      component.authService.currentUser.set({
        _id: 'adm_test',
        role: 'SUPER_ADMIN',
        full_name: 'Eng. Heba',
        email: 'admin@spidermath.edu'
      });

      component.onNotificationClick({
        _id: 'n_admin_grading',
        alert_category: 'ADMIN_BATCHED_SUBMISSIONS',
        title_ar: 'دفعة تسليمات',
        title_en: 'Submissions Batch',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/admin/grading-studio/asm_1',
        is_read: false,
        created_at: new Date().toISOString()
      });

      expect(navigateSpy).toHaveBeenCalledWith(['/admin'], { queryParams: { tab: 'grading' } });
    });

    it('should render notifications dropdown outside desktop-only container so mobile users can view it and enable background push', () => {
      const fixture = TestBed.createComponent(BrandHeaderComponent);
      const component = fixture.componentInstance;

      component.authService.currentUser.set({
        _id: 'std_mobile_1',
        role: 'STUDENT',
        full_name: 'Mobile Student',
        email: 'mobile@spidermath.edu'
      });
      fixture.detectChanges();

      component.notificationsService.isPushSupported.set(true);
      component.notificationsService.isPushSubscribed.set(false);
      component.notificationsService.isDropdownOpen.set(true);
      fixture.detectChanges();

      const dropdown: HTMLElement | null = fixture.nativeElement.querySelector('.notifications-dropdown');
      expect(dropdown).toBeTruthy();
      // Must NOT be nested inside a hidden md:block parent
      expect(dropdown?.closest('.hidden.md\\:block')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="push-notification-bar"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="enable-push-btn"]')).toBeTruthy();
    });
  });
});
