import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { HeaderNotificationsComponent } from './header-notifications.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { NotificationsService } from '../../../../core/services/notifications.service';

describe('HeaderNotificationsComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HeaderNotificationsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(AuthService).currentUser.set(null);
    TestBed.inject(NotificationsService).ngOnDestroy();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should assign z-layer-header-dropdown to notifications dropdown when opened', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;
    component.notificationsService.isDropdownOpen.set(true);
    fixture.detectChanges();

    const notifDropdown: HTMLElement | null = fixture.nativeElement.querySelector('.notifications-dropdown');
    expect(notifDropdown).toBeTruthy();
    expect(notifDropdown?.classList.contains('z-layer-header-dropdown')).toBeTrue();
  });

  it('should never render the Allow / Do not allow permission banner', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;

    spyOn(component.authService, 'isAuthenticated').and.returnValue(true);
    component.notificationsService.permissionStatus.set('default');
    component.notificationsService.isDropdownOpen.set(true);
    fixture.detectChanges();

    expect(component.notificationsService.notificationsEnabled()).toBeTrue();
    expect(component.notificationsService.isPromptDismissed()).toBeTrue();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).not.toContain('السماح');
    expect(text).not.toContain("Don't allow");
  });

  it('should toggle live alerts preference and display live in-app notification toast without browser permission', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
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
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const routerSpy = spyOn(router, 'navigateByUrl');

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

  it('should open notification dropdown when clicking a summary toast without action_url (R4)', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;

    expect(component.notificationsService.isDropdownOpen()).toBeFalse();

    component.onLiveToastClick({
      _id: 'summary_toast_test',
      alert_category: 'BATCH_SUMMARY',
      title_ar: 'لديك 4 إشعارات جديدة',
      title_en: 'You have 4 new notifications',
      body_ar: 'تنبيهات جديدة',
      body_en: 'New alerts',
      action_url: null,
      is_read: false,
      created_at: new Date().toISOString()
    });

    expect(component.notificationsService.isDropdownOpen()).toBeTrue();
    expect(component.notificationsService.activeToastNotification()).toBeNull();
  });

  it('should navigate super admin to /admin with tab queryParam when clicking /admin/* notification (R2)', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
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
});
