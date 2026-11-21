import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminAnalyticsShellComponent } from './admin-analytics-shell.component';

describe('AdminAnalyticsShellComponent', () => {
  let component: AdminAnalyticsShellComponent;
  let fixture: ComponentFixture<AdminAnalyticsShellComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAnalyticsShellComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAnalyticsShellComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('activeTab', 'analytics');
    fixture.componentRef.setInput('analytics', {
      registeredStudents: 10,
      activeSubscriptions: 2,
      pendingGradingCount: 1,
      pendingDevicesCount: 1,
      newLeadsCount: 3
    });
    fixture.detectChanges();
  });

  it('should create the admin analytics shell component', () => {
    expect(component).toBeTruthy();
  });

  it('should emit tabChange when selecting a tab', () => {
    spyOn(component.tabChange, 'emit');
    component.selectTab('curriculum');
    expect(component.tabChange.emit).toHaveBeenCalledWith('curriculum');
  });

  it('should emit backupExportRequested when backup button is triggered', () => {
    spyOn(component.backupExportRequested, 'emit');
    component.triggerBackup();
    expect(component.backupExportRequested.emit).toHaveBeenCalled();
  });

  it('should hide unread badge when explicit unreadCount is 0 even if read batchedNotifications exist (R2)', () => {
    fixture.componentRef.setInput('unreadCount', 0);
    fixture.componentRef.setInput('batchedNotifications', [
      {
        id: 'read_item_1',
        batchCount: 5,
        assessmentTitle: 'Quiz 1',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        timestamp: '10:00',
        isRead: true
      }
    ]);
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector('button .animate-bounce');
    expect(badge).toBeNull();
  });

  it('should close notifications flyout and emit notificationSelected when selectNotification is called (R2)', () => {
    spyOn(component.notificationSelected, 'emit');
    component.isNotificationsOpen.set(true);

    const item = {
      id: 'notif_1',
      batchCount: 1,
      assessmentTitle: 'Quiz 1',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      timestamp: '10:00',
      isRead: false
    };

    component.selectNotification(item);

    expect(component.isNotificationsOpen()).toBeFalse();
    expect(component.notificationSelected.emit).toHaveBeenCalledWith(item);
  });
});
