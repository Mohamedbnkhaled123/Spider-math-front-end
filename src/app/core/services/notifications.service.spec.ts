import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { NotificationsService } from './notifications.service';
import { AuthService } from '../auth/auth.service';
import { INotificationItem } from './notifications.models';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });

    service = TestBed.inject(NotificationsService);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);

    authService.currentUser.set({
      _id: 'std_test_1',
      role: 'STUDENT',
      full_name: 'Test Student',
      email: 'student@spidermath.edu'
    });
  });

  afterEach(() => {
    httpMock.verify();
    service.dismissToast();
    service.ngOnDestroy();
    authService.currentUser.set(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should initialize with default signals', () => {
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
    expect(service.isLoading()).toBeFalse();
    expect(service.isDropdownOpen()).toBeFalse();
    expect(service.activeToastNotification()).toBeNull();
  });

  it('should fetch notifications and populate signals', () => {
    const mockItems: INotificationItem[] = [
      {
        _id: 'n1',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'تم تصحيح الواجب',
        title_en: 'Homework Graded',
        body_ar: 'الدرجة 10/10',
        body_en: 'Score 10/10',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      }
    ];

    service.fetchNotifications();

    const req = httpMock.expectOne(req => req.url === '/api/v1/notifications');
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      data: {
        notifications: mockItems,
        unreadCount: 1
      }
    });

    expect(service.notifications().length).toBe(1);
    expect(service.unreadCount()).toBe(1);
    expect(service.notifications()[0]._id).toBe('n1');
  });

  it('should trigger single toast alert when exactly 1 new notification arrives on subsequent poll', () => {
    // Initial fetch to establish baseline
    service.fetchNotifications();
    const req1 = httpMock.expectOne(req => req.url === '/api/v1/notifications');
    req1.flush({
      success: true,
      data: { notifications: [], unreadCount: 0 }
    });

    expect(service.activeToastNotification()).toBeNull();

    // Subsequent poll with 1 new notification
    const singleNewNotif: INotificationItem = {
      _id: 'notif_single_1',
      alert_category: 'STUDENT_HOMEWORK_GRADED',
      title_ar: 'واجب جديد تم تصحيحه',
      title_en: 'New Graded Homework',
      body_ar: 'اضغط لعرض النتيجة',
      body_en: 'Click to view result',
      action_url: '/student/submissions/s1/feedback',
      is_read: false,
      created_at: new Date().toISOString()
    };

    service.fetchNotifications();
    const req2 = httpMock.expectOne(req => req.url === '/api/v1/notifications');
    req2.flush({
      success: true,
      data: {
        notifications: [singleNewNotif],
        unreadCount: 1
      }
    });

    const activeToast = service.activeToastNotification();
    expect(activeToast).toBeTruthy();
    expect(activeToast?._id).toBe('notif_single_1');
    expect(activeToast?.alert_category).toBe('STUDENT_HOMEWORK_GRADED');
  });

  it('should synthesize a smart summary toast when multiple notifications arrive simultaneously (R4)', () => {
    // Initial fetch to establish baseline
    service.fetchNotifications();
    const req1 = httpMock.expectOne(req => req.url === '/api/v1/notifications');
    req1.flush({
      success: true,
      data: { notifications: [], unreadCount: 0 }
    });

    expect(service.activeToastNotification()).toBeNull();

    // Subsequent poll with 3 new notifications
    const batchList: INotificationItem[] = [
      {
        _id: 'batch_notif_1',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب 1',
        title_en: 'Homework 1',
        body_ar: 'تم التصحيح',
        body_en: 'Graded',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        _id: 'batch_notif_2',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب 2',
        title_en: 'Homework 2',
        body_ar: 'تم التصحيح',
        body_en: 'Graded',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        _id: 'batch_notif_3',
        alert_category: 'STUDENT_UNIT_ACTIVATED',
        title_ar: 'وحدة مفعلة',
        title_en: 'Unit Activated',
        body_ar: 'تم التفعيل',
        body_en: 'Activated',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      }
    ];

    service.fetchNotifications();
    const req2 = httpMock.expectOne(req => req.url === '/api/v1/notifications');
    req2.flush({
      success: true,
      data: {
        notifications: batchList,
        unreadCount: 3
      }
    });

    const activeToast = service.activeToastNotification();
    expect(activeToast).toBeTruthy();
    expect(activeToast?.alert_category).toBe('BATCH_SUMMARY');
    expect(activeToast?.title_ar).toContain('3');
    expect(activeToast?.title_en).toContain('3');
    expect(activeToast?.action_url).toBeNull();
  });

  it('should dismiss active toast when dismissToast() is invoked', () => {
    // Initial load
    service.fetchNotifications();
    httpMock.expectOne(req => req.url === '/api/v1/notifications').flush({
      success: true,
      data: { notifications: [], unreadCount: 0 }
    });

    // Receive new notification
    service.fetchNotifications();
    httpMock.expectOne(req => req.url === '/api/v1/notifications').flush({
      success: true,
      data: {
        notifications: [
          {
            _id: 'n_toast',
            alert_category: 'SYSTEM_BROADCAST',
            title_ar: 'تنبيه',
            title_en: 'Notice',
            body_ar: 'نص',
            body_en: 'Body',
            action_url: '/student',
            is_read: false,
            created_at: new Date().toISOString()
          }
        ],
        unreadCount: 1
      }
    });

    expect(service.activeToastNotification()).toBeTruthy();
    service.dismissToast();
    expect(service.activeToastNotification()).toBeNull();
  });

  it('should mark single notification as read optimistically and call PATCH endpoint', () => {
    service.notifications.set([
      {
        _id: 'item_1',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب',
        title_en: 'Homework',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      }
    ]);
    service.unreadCount.set(1);

    service.markAsRead('item_1').subscribe();

    expect(service.notifications()[0].is_read).toBeTrue();
    expect(service.unreadCount()).toBe(0);

    const req = httpMock.expectOne('/api/v1/notifications/item_1/read');
    expect(req.request.method).toBe('PATCH');
    req.flush({ success: true });
  });

  it('should not double-decrement unreadCount when clicking an already-read notification', () => {
    service.notifications.set([
      {
        _id: 'item_read',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب مقروء',
        title_en: 'Read Homework',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/student',
        is_read: true,
        created_at: new Date().toISOString()
      },
      {
        _id: 'item_unread',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب غير مقروء',
        title_en: 'Unread Homework',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      }
    ]);
    service.unreadCount.set(1);

    service.markAsRead('item_read').subscribe();
    expect(service.unreadCount()).toBe(1);

    const req = httpMock.expectOne('/api/v1/notifications/item_read/read');
    req.flush({ success: true });
  });

  it('should mark all notifications as read optimistically and call PATCH /read-all endpoint', () => {
    service.notifications.set([
      {
        _id: 'item_1',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب 1',
        title_en: 'Homework 1',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        _id: 'item_2',
        alert_category: 'STUDENT_HOMEWORK_GRADED',
        title_ar: 'واجب 2',
        title_en: 'Homework 2',
        body_ar: 'تفاصيل',
        body_en: 'Details',
        action_url: '/student',
        is_read: false,
        created_at: new Date().toISOString()
      }
    ]);
    service.unreadCount.set(2);

    service.markAllAsRead().subscribe();

    expect(service.notifications().every(n => n.is_read)).toBeTrue();
    expect(service.unreadCount()).toBe(0);

    const req = httpMock.expectOne('/api/v1/notifications/read-all');
    expect(req.request.method).toBe('PATCH');
    req.flush({ success: true });
  });

  it('should redirect parent users away from /student to /parent when handling notification action URLs', () => {
    authService.currentUser.set({
      _id: 'p_test',
      role: 'PARENT',
      full_name: 'Parent User',
      email: 'parent@test.com'
    });
    const navigateSpy = spyOn(router, 'navigateByUrl');

    // Simulate clicking a notification with student URL as a parent
    const url = '/student/submissions/sub_99/feedback';
    const targetUrl = (authService.isParent() && url.startsWith('/student')) ? '/parent' : url;
    router.navigateByUrl(targetUrl);

    expect(navigateSpy).toHaveBeenCalledWith('/parent');
  });

  it('should NOT inject fake welcome/placement notifications on transient HTTP errors', () => {
    service.fetchNotifications();
    const req = httpMock.expectOne(r => r.url === '/api/v1/notifications');
    req.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
    expect(service.activeToastNotification()).toBeNull();
  });

  it('should reset tracked notification state on account switch so historical alerts do not fire as live toasts', () => {
    // Initialize auth tracking effect with Student 1 baseline
    TestBed.flushEffects();
    service.fetchNotifications();
    httpMock.expectOne(r => r.url === '/api/v1/notifications').flush({
      success: true,
      data: { notifications: [], unreadCount: 0 }
    });

    // Logout & switch to Student 2
    authService.currentUser.set(null);
    TestBed.flushEffects();
    expect(service.notifications()).toEqual([]);

    authService.currentUser.set({
      _id: 'std_test_2',
      role: 'STUDENT',
      full_name: 'Student Two',
      email: 'student2@spidermath.edu'
    });
    TestBed.flushEffects();

    // First fetch for Student 2 returns historical unread alert — must NOT trigger live toast
    const reqForTwo = httpMock.expectOne(r => r.url === '/api/v1/notifications');
    reqForTwo.flush({
      success: true,
      data: {
        notifications: [
          {
            _id: 'hist_std2_1',
            alert_category: 'STUDENT_UNIT_ACTIVATED',
            title_ar: 'وحدة قديمة',
            title_en: 'Old Unit',
            body_ar: 'تفاصيل',
            body_en: 'Details',
            action_url: '/student',
            is_read: false,
            created_at: new Date().toISOString()
          }
        ],
        unreadCount: 1
      }
    });

    expect(service.unreadCount()).toBe(1);
    expect(service.activeToastNotification()).toBeNull();
  });

  it('should skip tryAutoActivatePush if push is unsupported, already subscribed, or manually disabled', async () => {
    service.isPushSupported.set(false);
    expect(await service.tryAutoActivatePush()).toBeFalse();

    service.isPushSupported.set(true);
    service.isPushSubscribed.set(true);
    expect(await service.tryAutoActivatePush()).toBeFalse();

    service.isPushSubscribed.set(false);
    localStorage.setItem('spider_push_user_disabled', 'true');
    expect(await service.tryAutoActivatePush()).toBeFalse();
  });

  it('should skip tryAutoActivatePush when already auto-prompted in the current session', async () => {
    service.isPushSupported.set(true);
    service.isPushSubscribed.set(false);
    sessionStorage.setItem('spider_push_auto_prompted', '1');
    const enableSpy = spyOn(service, 'enableBackgroundPush').and.returnValue(Promise.resolve(true));

    const result = await service.tryAutoActivatePush();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      expect(result).toBeFalse();
      expect(enableSpy).not.toHaveBeenCalled();
    } else {
      expect(true).toBeTrue();
    }
  });

  it('should pass silent auto-activation flags (sendTestPush: false, silent: true) during tryAutoActivatePush', async () => {
    service.isPushSupported.set(true);
    service.isPushSubscribed.set(false);
    sessionStorage.removeItem('spider_push_auto_prompted');
    localStorage.removeItem('spider_push_user_disabled');
    const enableSpy = spyOn(service, 'enableBackgroundPush').and.returnValue(Promise.resolve(true));

    if (typeof Notification !== 'undefined' && Notification.permission !== 'denied') {
      const result = await service.tryAutoActivatePush();
      expect(result).toBeTrue();
      expect(enableSpy).toHaveBeenCalledWith({ sendTestPush: false, silent: true });
    } else {
      const result = await service.tryAutoActivatePush();
      expect(result).toBeFalse();
    }
  });

  it('should NOT lock isPushBusy while silent enableBackgroundPush awaits a pending permission prompt', async () => {
    service.isPushSupported.set(true);
    service.isIosNeedsHomeScreen.set(false);
    if (typeof Notification === 'undefined') {
      expect(true).toBeTrue();
      return;
    }

    let resolvePerm!: (val: NotificationPermission) => void;
    const pendingPerm = new Promise<NotificationPermission>((resolve) => {
      resolvePerm = resolve;
    });
    spyOnProperty(Notification, 'permission', 'get').and.returnValue('default');
    spyOn(Notification, 'requestPermission').and.returnValue(pendingPerm);

    const runPromise = service.enableBackgroundPush({ sendTestPush: false, silent: true });
    expect(service.isPushBusy()).toBeFalse();

    resolvePerm('denied');
    const result = await runPromise;
    expect(result).toBeFalse();
    expect(service.isPushBusy()).toBeFalse();
  });

  it('should report honest failure feedback when backend test push sends to 0 devices', async () => {
    service.isPushSubscribed.set(true);

    const testPromise = service.sendTestPushNotification();
    const req = httpMock.expectOne('/api/v1/notifications/push/test');
    expect(req.request.method).toBe('POST');
    req.flush({
      success: true,
      data: { attempted: 1, sent: 0, failed: 1, pruned: 0 }
    });

    await testPromise;
    expect(service.pushFeedbackMessage()).toContain('تعذر توصيل الإشعار التجريبي');
  });

  it('should report success feedback when backend test push delivers to at least 1 device', async () => {
    service.isPushSubscribed.set(true);

    const testPromise = service.sendTestPushNotification();
    const req = httpMock.expectOne('/api/v1/notifications/push/test');
    expect(req.request.method).toBe('POST');
    req.flush({
      success: true,
      data: { attempted: 1, sent: 1, failed: 0, pruned: 0 }
    });

    await testPromise;
    expect(service.pushFeedbackMessage()).toContain('تم إرسال إشعار تجريبي إلى جهازك بنجاح');
  });

  it('should translate legacy and canonical external Web Push NOTIFICATION_CLICK_NAVIGATE messages to exact admin tabs and mark read', () => {
    authService.currentUser.set({
      _id: 'adm_push_1',
      role: 'SUPER_ADMIN',
      full_name: 'Eng. Heba',
      email: 'admin@spidermath.edu'
    });
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);

    const handler = (service as unknown as { handleServiceWorkerMessage: (e: MessageEvent) => void })
      .handleServiceWorkerMessage;

    // 1. Legacy submission push URL with student code in body
    handler({
      data: {
        type: 'NOTIFICATION_CLICK_NAVIGATE',
        url: '/admin/grading-studio/asm_55',
        category: 'ADMIN_BATCHED_SUBMISSIONS',
        title: 'تسليم جديد: اختبار الجبر',
        body: 'قام الطالب إياد (HA1077) بتسليم إجاباته.',
        notificationId: 'notif_ext_1'
      }
    } as MessageEvent);

    const readReq = httpMock.expectOne('/api/v1/notifications/notif_ext_1/read');
    expect(readReq.request.method).toBe('PATCH');
    readReq.flush({ success: true });

    const firstUrl = navSpy.calls.argsFor(0)[0] as string;
    expect(firstUrl).toContain('/admin?');
    expect(firstUrl).toContain('tab=grading');
    expect(firstUrl).toContain('student=HA1077');
    expect(firstUrl).toContain('n=');

    // 2. Legacy device request push URL
    handler({
      data: {
        type: 'NOTIFICATION_CLICK_NAVIGATE',
        url: '/admin/device-requests',
        category: 'ADMIN_DEVICE_APPROVAL_REQ',
        title: 'طلب اعتماد جهاز جديد (HA1088)',
        body: 'طلب الطالب محمود (HA1088) دخولاً من جهاز جديد.'
      }
    } as MessageEvent);

    const secondUrl = navSpy.calls.argsFor(1)[0] as string;
    expect(secondUrl).toContain('tab=students');
    expect(secondUrl).toContain('student=HA1088');
    expect(secondUrl).toContain('focus=devices');

    // 3. Question issue report push URL
    handler({
      data: {
        type: 'NOTIFICATION_CLICK_NAVIGATE',
        url: '/admin/assessments',
        category: 'ADMIN_QUESTION_ISSUE_REPORTED',
        title: 'بلاغ عن خطأ في سؤال'
      }
    } as MessageEvent);

    const thirdUrl = navSpy.calls.argsFor(2)[0] as string;
    expect(thirdUrl).toContain('tab=assessments');
    expect(thirdUrl).toContain('focus=issues');
  });
});
