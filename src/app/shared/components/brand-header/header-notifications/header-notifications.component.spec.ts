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

    expect(navigateSpy).toHaveBeenCalledWith(['/admin'], {
      queryParams: jasmine.objectContaining({ tab: 'grading', n: jasmine.any(String) })
    });
  });

  it('should extract HA code from student notification text and trigger student focus even without action_url query param', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate');
    const triggerSpy = spyOn(
      (component as any).adminUiTrigger,
      'requestStudentFocus'
    ).and.callThrough();

    component.authService.currentUser.set({
      _id: 'adm_test',
      role: 'SUPER_ADMIN',
      full_name: 'Eng. Heba',
      email: 'admin@spidermath.edu'
    });

    component.onNotificationClick({
      _id: 'n_admin_new_student',
      alert_category: 'ADMIN_NEW_STUDENT_REGISTERED',
      title_ar: 'تسجيل طالب جديد (HA1025)',
      title_en: 'New Student Registered (HA1025)',
      body_ar: 'سجّل الطالب أحمد (HA1025) حساباً جديداً.',
      body_en: 'Student Ahmed (HA1025) registered.',
      action_url: '/admin/students',
      is_read: false,
      created_at: new Date().toISOString()
    });

    expect(triggerSpy).toHaveBeenCalledWith('HA1025', false);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin'], {
      queryParams: jasmine.objectContaining({ tab: 'students', student: 'HA1025', n: jasmine.any(String) })
    });

    component.onNotificationClick({
      _id: 'n_admin_no_url',
      alert_category: 'ADMIN_NEW_STUDENT_REGISTERED',
      title_ar: 'تسجيل طالب جديد (HA1099)',
      title_en: 'New Student Registered (HA1099)',
      body_ar: 'سجّل الطالب عمر (HA1099).',
      body_en: 'Student Omar (HA1099).',
      action_url: null,
      is_read: false,
      created_at: new Date().toISOString()
    });

    expect(triggerSpy).toHaveBeenCalledWith('HA1099', false);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin'], {
      queryParams: jasmine.objectContaining({ tab: 'students', student: 'HA1099', n: jasmine.any(String) })
    });
  });

  it('should trigger device queue focus and preserve focus=devices queryParam for ADMIN_DEVICE_APPROVAL_REQ notifications', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate');
    const triggerSpy = spyOn(
      (component as any).adminUiTrigger,
      'requestStudentFocus'
    ).and.callThrough();

    component.authService.currentUser.set({
      _id: 'adm_test',
      role: 'SUPER_ADMIN',
      full_name: 'Eng. Heba',
      email: 'admin@spidermath.edu'
    });

    component.onNotificationClick({
      _id: 'n_admin_dev',
      alert_category: 'ADMIN_DEVICE_APPROVAL_REQ',
      title_ar: 'طلب اعتماد جهاز جديد (HA1042)',
      title_en: 'New Device Approval Request (HA1042)',
      body_ar: 'طلب الطالب محمود (HA1042) دخولاً من جهاز جديد.',
      body_en: 'Student Mahmoud (HA1042) requested a new device.',
      action_url: '/admin/device-requests',
      is_read: false,
      created_at: new Date().toISOString()
    });

    expect(triggerSpy).toHaveBeenCalledWith('HA1042', true);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin'], {
      queryParams: jasmine.objectContaining({
        tab: 'students',
        student: 'HA1042',
        focus: 'devices',
        n: jasmine.any(String)
      })
    });
  });

  it('should trigger issue reports inbox and unique navigation nonces for ADMIN_QUESTION_ISSUE_REPORTED and repeated clicks', () => {
    const fixture = TestBed.createComponent(HeaderNotificationsComponent);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate');
    const issueTriggerSpy = spyOn(
      (component as unknown as { adminUiTrigger: { requestIssueReportsInbox: () => void } }).adminUiTrigger,
      'requestIssueReportsInbox'
    ).and.callThrough();

    component.authService.currentUser.set({
      _id: 'adm_test',
      role: 'SUPER_ADMIN',
      full_name: 'Eng. Heba',
      email: 'admin@spidermath.edu'
    });

    const issueNotif = {
      _id: 'n_admin_issue_1',
      alert_category: 'ADMIN_QUESTION_ISSUE_REPORTED',
      title_ar: 'بلاغ عن خطأ في سؤال (السؤال رقم 3)',
      title_en: 'Question Issue Reported (Question #3)',
      body_ar: 'أبلغ الطالب سيف (HA1055) عن خطأ.',
      body_en: 'Student Saif (HA1055) reported an issue.',
      action_url: '/admin/assessments',
      is_read: false,
      created_at: new Date().toISOString()
    };

    component.onNotificationClick(issueNotif);
    component.onNotificationClick(issueNotif);

    expect(issueTriggerSpy).toHaveBeenCalledTimes(2);
    expect(navigateSpy).toHaveBeenCalledTimes(2);
    const firstParams = (navigateSpy.calls.argsFor(0)[1] as { queryParams: Record<string, string> }).queryParams;
    const secondParams = (navigateSpy.calls.argsFor(1)[1] as { queryParams: Record<string, string> }).queryParams;
    expect(firstParams['tab']).toBe('assessments');
    expect(firstParams['focus']).toBe('issues');
    expect(firstParams['n']).toBeTruthy();
    expect(secondParams['n']).not.toBe(firstParams['n']);
  });
});
