import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SuperAdminDashboardComponent } from './super-admin-dashboard.component';

describe('SuperAdminDashboardComponent', () => {
  let component: SuperAdminDashboardComponent;
  let fixture: ComponentFixture<SuperAdminDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SuperAdminDashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SuperAdminDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.notificationsService.ngOnDestroy();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should create the admin dashboard component', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize admin signals properly as arrays', () => {
    expect(Array.isArray(component.pendingDevices())).toBeTrue();
    expect(Array.isArray(component.pendingGrading())).toBeTrue();
    expect(Array.isArray(component.unitsList())).toBeTrue();
    expect(Array.isArray(component.leadsList())).toBeTrue();
  });

  it('should control desktop tools and notifications flyouts cleanly', () => {
    expect(component.isDesktopToolsOpen()).toBeFalse();
    expect(component.isDesktopNotificationsOpen()).toBeFalse();

    // Toggle tools open
    component.toggleDesktopTools();
    expect(component.isDesktopToolsOpen()).toBeTrue();
    expect(component.isDesktopNotificationsOpen()).toBeFalse();

    // Toggle notifications open (must close tools)
    component.toggleDesktopNotifications();
    expect(component.isDesktopToolsOpen()).toBeFalse();
    expect(component.isDesktopNotificationsOpen()).toBeTrue();

    // Close flyouts
    component.closeDesktopFlyouts();
    expect(component.isDesktopToolsOpen()).toBeFalse();
    expect(component.isDesktopNotificationsOpen()).toBeFalse();
  });

  it('should render desktop workspace navigation bar with comfortable clearance and relative z-20 layout', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    const desktopBar = hostEl.querySelector('main .spider-rim-glass-card');
    expect(desktopBar).toBeTruthy();
    expect(desktopBar?.classList.contains('relative')).toBeTrue();
    expect(desktopBar?.classList.contains('z-20')).toBeTrue();
    expect(desktopBar?.classList.contains('overflow-visible')).toBeTrue();
    expect(desktopBar?.classList.contains('sticky')).toBeFalse();
  });

  it('should render desktop inline tools tray with system maintenance actions when opened', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    expect(component.isDesktopToolsOpen()).toBeFalse();

    component.toggleDesktopTools();
    fixture.detectChanges();

    expect(component.isDesktopToolsOpen()).toBeTrue();
    const tray = hostEl.querySelector('[data-testid="desktop-tools-tray"]');
    expect(tray).toBeTruthy();
    expect(tray?.textContent).toContain('نسخة احتياطية');
    expect(tray?.textContent).toContain('تفريغ الواجبات');
    expect(tray?.textContent).toContain('أمان الدخول');

    // Test clicking security settings tool closes tray and opens modal
    spyOn(component, 'openSecuritySettingsModal').and.callThrough();
    const securityBtn = Array.from(tray!.querySelectorAll('button')).find(b => b.textContent?.includes('أمان الدخول'));
    expect(securityBtn).toBeTruthy();
    securityBtn!.click();
    fixture.detectChanges();

    expect(component.openSecuritySettingsModal).toHaveBeenCalled();
    expect(component.isDesktopToolsOpen()).toBeFalse();
    expect(component.isSecuritySettingsModalOpen()).toBeTrue();
    component.isSecuritySettingsModalOpen.set(false);
  });

  it('should close desktop tools tray when clicking the backdrop overlay', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    component.isDesktopToolsOpen.set(true);
    fixture.detectChanges();

    const backdrop = hostEl.querySelector('.fixed.inset-0.z-10') as HTMLElement | null;
    expect(backdrop).toBeTruthy();

    backdrop!.click();
    fixture.detectChanges();

    expect(component.isDesktopToolsOpen()).toBeFalse();
    expect(hostEl.querySelector('[data-testid="desktop-tools-tray"]')).toBeFalsy();
  });

  it('should render toast notification with z-layer-toast above modals and opaque glass surface', () => {
    component.triggerToast('تم حذف السؤال', 'warning');
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    const toastLayer = hostEl.querySelector('.z-layer-toast') as HTMLElement | null;
    expect(toastLayer).toBeTruthy();
    expect(toastLayer?.classList.contains('z-layer-modal')).toBeFalse();
    expect(toastLayer?.textContent).toContain('تم حذف السؤال');

    const card = toastLayer?.querySelector('.bg-surface-card\\/95');
    expect(card).toBeTruthy();
    component.toastMessage.set(null);
  });

  describe('Live Notification Bell & Task Navigation (R2)', () => {
    it('should derive batchedNotifications from notificationsService', () => {
      component.notificationsService.notifications.set([
        {
          _id: 'notif_adm_1',
          alert_category: 'ADMIN_BATCHED_SUBMISSIONS',
          title_ar: 'دفعة تسليمات جديدة (5 طلاب)',
          title_en: 'New Submissions Batch (5 Students)',
          body_ar: 'قام 5 طلاب بتسليم الواجب',
          body_en: '5 students submitted homework',
          action_url: '/admin/grading-studio/asm_123',
          batch_counter: 5,
          is_read: false,
          created_at: new Date().toISOString()
        } as any
      ]);
      fixture.detectChanges();

      const batched = component.batchedNotifications();
      expect(batched.length).toBe(1);
      expect(batched[0].id).toBe('notif_adm_1');
      expect(batched[0].batchCount).toBe(5);
      expect(batched[0].alertCategory).toBe('ADMIN_BATCHED_SUBMISSIONS');
    });

    it('should render unread badge when notificationsService has unread notifications', () => {
      component.notificationsService.unreadCount.set(4);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const bellBadge = hostEl.querySelector('button .animate-bounce');
      expect(bellBadge).toBeTruthy();
      expect(bellBadge?.textContent?.trim()).toBe('4');
    });

    it('should route to grading studio when clicking a submission batch alert', () => {
      spyOn(component, 'setTab');
      spyOn(component.notificationsService, 'markAsRead').and.callThrough();

      const item = {
        id: 'item_sub_1',
        batchCount: 5,
        assessmentTitle: 'واجب الجبر',
        curriculum: 'تصحيح الواجبات',
        gradeLevel: '—',
        timestamp: '10:00',
        isRead: false,
        actionUrl: '/admin/grading-studio/asm_1',
        alertCategory: 'ADMIN_BATCHED_SUBMISSIONS',
        body: '5 submissions'
      };

      component.handleNotificationClick(item);

      expect(component.notificationsService.markAsRead).toHaveBeenCalledWith('item_sub_1');
      expect(component.setTab).toHaveBeenCalledWith('grading');
      expect(component.isDesktopNotificationsOpen()).toBeFalse();
    });

    it('should route to students tab when clicking a device approval alert', () => {
      spyOn(component, 'setTab');

      const item = {
        id: 'item_dev_1',
        batchCount: 1,
        assessmentTitle: 'طلب جهاز جديد',
        curriculum: 'اعتماد الأجهزة',
        gradeLevel: '—',
        timestamp: '10:05',
        isRead: true,
        actionUrl: '/admin/device-approvals',
        alertCategory: 'ADMIN_DEVICE_APPROVAL_REQ'
      };

      component.handleNotificationClick(item);

      expect(component.setTab).toHaveBeenCalledWith('students');
    });

    it('should route to leads CMS tab when clicking a lead alert', () => {
      spyOn(component, 'setTab');

      const item = {
        id: 'item_lead_1',
        batchCount: 1,
        assessmentTitle: 'عميل جديد',
        curriculum: 'عملاء جدد',
        gradeLevel: '—',
        timestamp: '10:10',
        isRead: true,
        actionUrl: '/admin/leads',
        alertCategory: 'ADMIN_NEW_LEAD_INSTANT'
      };

      component.handleNotificationClick(item);

      expect(component.setTab).toHaveBeenCalledWith('leads_cms');
    });

    it('should mark all notifications as read when markAllNotificationsAsRead() is called', () => {
      spyOn(component.notificationsService, 'markAllAsRead').and.callThrough();

      component.markAllNotificationsAsRead();

      expect(component.notificationsService.markAllAsRead).toHaveBeenCalled();
    });
  });
});
