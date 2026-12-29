import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { LiveGroupsStudioComponent } from './live-groups-studio.component';
import { cycleLiveAttendanceStatus } from './live-groups.models';

describe('LiveGroupsStudioComponent & 15-Second Attendance', () => {
  let component: LiveGroupsStudioComponent;
  let fixture: ComponentFixture<LiveGroupsStudioComponent>;
  let httpMock: HttpTestingController;

  const mockGroupsResponse = {
    success: true,
    data: [
      {
        id: 'grp_1',
        name: 'مجموعة 3 ثانوي - سبت وثلاثاء',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        scheduleLabel: 'سبت وثلاثاء 6م',
        isActive: true,
        createdAt: '2026-05-01T00:00:00.000Z',
        membersCount: 2,
        activeMembersCount: 1,
        expiringSoonCount: 0,
        renewalDueCount: 1,
        members: [
          {
            id: 'mem_1',
            studentId: 'stu_1',
            groupId: 'grp_1',
            fullName: 'أحمد طارق',
            studentCode: 'HA1010',
            phone: '01011111111',
            parentPhone: '01099999999',
            curriculum: 'EGYPTIAN',
            gradeLevel: 'SEC_3',
            joinedAt: '2026-05-01T00:00:00.000Z',
            subscriptionStartDate: '2026-05-01T00:00:00.000Z',
            subscriptionDurationDays: 30,
            subscriptionRenewalDate: '2026-06-20T00:00:00.000Z',
            renewalStatus: 'ACTIVE',
            daysRemaining: 14,
            lastPreRenewalAlertAt: null,
            lastDueRenewalAlertAt: null,
            isActive: true
          },
          {
            id: 'mem_2',
            studentId: 'stu_2',
            groupId: 'grp_1',
            fullName: 'سارة علي',
            studentCode: 'HA1011',
            phone: '01022222222',
            parentPhone: '01088888888',
            curriculum: 'EGYPTIAN',
            gradeLevel: 'SEC_3',
            joinedAt: '2026-04-01T00:00:00.000Z',
            subscriptionStartDate: '2026-04-01T00:00:00.000Z',
            subscriptionDurationDays: 30,
            subscriptionRenewalDate: '2026-05-01T00:00:00.000Z',
            renewalStatus: 'RENEWAL_DUE',
            daysRemaining: 0,
            lastPreRenewalAlertAt: null,
            lastDueRenewalAlertAt: null,
            isActive: true
          }
        ]
      },
      {
        id: 'grp_2',
        name: 'مجموعة 3 ثانوي - Private',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        scheduleLabel: 'Private',
        isActive: true,
        createdAt: '2026-05-02T00:00:00.000Z',
        membersCount: 0,
        activeMembersCount: 0,
        expiringSoonCount: 0,
        renewalDueCount: 0,
        members: []
      }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LiveGroupsStudioComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LiveGroupsStudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const listReq = httpMock.expectOne('/api/v1/admin/live-groups');
    expect(listReq.request.method).toBe('GET');
    listReq.flush(mockGroupsResponse);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should cycle attendance status strictly in order PRESENT -> ABSENT -> LATE -> EXCUSED -> PRESENT', () => {
    expect(cycleLiveAttendanceStatus('PRESENT')).toBe('ABSENT');
    expect(cycleLiveAttendanceStatus('ABSENT')).toBe('LATE');
    expect(cycleLiveAttendanceStatus('LATE')).toBe('EXCUSED');
    expect(cycleLiveAttendanceStatus('EXCUSED')).toBe('PRESENT');
  });

  it('should render group student roster with renewal countdown badges', () => {
    const el: HTMLElement = fixture.nativeElement;
    const rows = el.querySelectorAll('[data-testid="live-member-row"]');
    expect(rows.length).toBe(2);
    expect(el.textContent).toContain('أحمد طارق');
    expect(el.textContent).toContain('سارة علي');
    expect(el.textContent).toContain('مطلوب تجديد');
    expect(el.textContent).toContain('نشط');
  });

  it('should switch to 15-second attendance view, tap-cycle student status, and save', () => {
    component.activeView.set('attendance');
    fixture.detectChanges();

    const attReq = httpMock.expectOne((r) =>
      r.url === '/api/v1/admin/live-groups/grp_1/attendance' && r.method === 'GET'
    );
    attReq.flush({
      success: true,
      data: {
        groupId: 'grp_1',
        groupName: 'مجموعة 3 ثانوي - سبت وثلاثاء',
        scheduleLabel: 'سبت وثلاثاء 6م',
        sessionDateKey: '2026-06-06',
        isSaved: false,
        updatedAt: null,
        entries: [
          {
            studentId: 'stu_1',
            fullName: 'أحمد طارق',
            studentCode: 'HA1010',
            status: 'PRESENT',
            note: '',
            renewalStatus: 'ACTIVE',
            daysRemaining: 14
          },
          {
            studentId: 'stu_2',
            fullName: 'سارة علي',
            studentCode: 'HA1011',
            status: 'PRESENT',
            note: '',
            renewalStatus: 'RENEWAL_DUE',
            daysRemaining: 0
          }
        ]
      }
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const studentRows = el.querySelectorAll('[data-testid="attendance-student-row"]');
    expect(studentRows.length).toBe(2);

    // Tap second student once: PRESENT -> ABSENT
    (studentRows[1] as HTMLElement).click();
    fixture.detectChanges();

    const pills = el.querySelectorAll('[data-testid="attendance-status-pill"]');
    expect(pills[0].textContent?.trim()).toBe('حاضر');
    expect(pills[1].textContent?.trim()).toBe('غائب');

    const saveBtn = el.querySelector('[data-testid="save-attendance-btn"]') as HTMLButtonElement;
    saveBtn.click();

    const putReq = httpMock.expectOne('/api/v1/admin/live-groups/grp_1/attendance');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.entries[0].status).toBe('PRESENT');
    expect(putReq.request.body.entries[1].status).toBe('ABSENT');

    putReq.flush({
      success: true,
      data: {
        sessionDateKey: '2026-06-06',
        savedCount: 2,
        absentCount: 1,
        notifiedParentsCount: 1
      }
    });
  });

  it('should cancel stale attendance roster request when teacher switches groups quickly', () => {
    component.activeView.set('attendance');
    fixture.detectChanges();

    const firstReq = httpMock.expectOne((r) =>
      r.url === '/api/v1/admin/live-groups/grp_1/attendance' && r.method === 'GET'
    );

    const selectEl = fixture.nativeElement.querySelector(
      '[data-testid="attendance-group-select"]'
    ) as HTMLSelectElement;
    selectEl.value = 'grp_2';
    selectEl.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(firstReq.cancelled).toBeTrue();

    const secondReq = httpMock.expectOne((r) =>
      r.url === '/api/v1/admin/live-groups/grp_2/attendance' && r.method === 'GET'
    );
    secondReq.flush({
      success: true,
      data: {
        groupId: 'grp_2',
        groupName: 'مجموعة 3 ثانوي - Private',
        scheduleLabel: 'Private',
        sessionDateKey: '2026-06-06',
        isSaved: false,
        updatedAt: null,
        entries: [
          {
            studentId: 'stu_private_1',
            fullName: 'يوسف برايفِت',
            studentCode: 'HA9001',
            status: 'PRESENT',
            note: '',
            renewalStatus: 'ACTIVE',
            daysRemaining: 20
          }
        ]
      }
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('يوسف برايفِت');
    expect(el.textContent).not.toContain('أحمد طارق');
  });

  it('should validate invalid renewal duration and submit valid renew and 1-click transfer actions', () => {
    const emittedToasts: Array<{ text: string; type: string }> = [];
    component.toastTriggered.subscribe((t) => emittedToasts.push(t));

    // Reject 0 duration days client-side without firing HTTP
    const dueMember = component.groups()[0].members[1];
    component.openRenewModal(dueMember);
    component.renewDurationDays.set(0);
    component.submitRenewMember();
    expect(emittedToasts.some((t) => t.type === 'warning')).toBeTrue();

    // Valid renew submits PATCH
    component.renewStartDate.set('2026-06-10');
    component.renewDurationDays.set(30);
    component.submitRenewMember();

    const renewReq = httpMock.expectOne('/api/v1/admin/live-groups/grp_1/members/stu_2/renew');
    expect(renewReq.request.method).toBe('PATCH');
    expect(renewReq.request.body).toEqual({
      subscription_start_date: '2026-06-10',
      subscription_duration_days: 30
    });
    renewReq.flush({ success: true, data: {} });
    httpMock.expectOne('/api/v1/admin/live-groups').flush(mockGroupsResponse);

    // 1-click transfer submits POST
    const activeMember = component.groups()[0].members[0];
    component.openTransferModal(activeMember);
    expect(component.transferTargetGroupId()).toBe('grp_2');
    component.submitTransferMember();

    const transferReq = httpMock.expectOne('/api/v1/admin/live-groups/grp_1/members/stu_1/transfer');
    expect(transferReq.request.method).toBe('POST');
    expect(transferReq.request.body).toEqual({ target_group_id: 'grp_2' });
    transferReq.flush({ success: true, data: {} });
    httpMock.expectOne('/api/v1/admin/live-groups').flush(mockGroupsResponse);
  });

  it('should filter eligible students by group grade by default and allow multi-select batch add', () => {
    fixture.componentRef.setInput('studentsList', [
      {
        id: 'stu_s3_a',
        name: 'عمر 3 ثانوي',
        haCode: 'HA3001',
        email: 'a@example.com',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        role: 'STUDENT',
        hasActiveSubscription: true,
        subscriptionStatus: 'ACTIVE',
        totalXp: 0,
        approvedDevices: 1,
        isLocked: false,
        isLeaderboardHidden: false
      },
      {
        id: 'stu_s3_b',
        name: 'منى 3 ثانوي',
        haCode: 'HA3002',
        email: 'b@example.com',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        role: 'STUDENT',
        hasActiveSubscription: true,
        subscriptionStatus: 'ACTIVE',
        totalXp: 0,
        approvedDevices: 1,
        isLocked: false,
        isLeaderboardHidden: false
      },
      {
        id: 'stu_p1_other',
        name: 'طفل 1 إعدادي',
        haCode: 'HA1009',
        email: 'c@example.com',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'PREP_1',
        role: 'STUDENT',
        hasActiveSubscription: true,
        subscriptionStatus: 'ACTIVE',
        totalXp: 0,
        approvedDevices: 1,
        isLocked: false,
        isLeaderboardHidden: false
      }
    ]);
    fixture.detectChanges();

    component.openAddMemberModal();
    fixture.detectChanges();

    // Only SEC_3 EGYPTIAN students appear by default (PREP_1 excluded)
    expect(component.eligibleStudentsToAdd().map((s) => s.id)).toEqual(['stu_s3_a', 'stu_s3_b']);

    // Toggling show-all includes PREP_1 student
    component.addMemberShowAllGrades.set(true);
    fixture.detectChanges();
    expect(component.eligibleStudentsToAdd().length).toBe(3);

    // Back to group grade only, select all, and submit batch add
    component.addMemberShowAllGrades.set(false);
    component.selectAllVisibleAddMembers();
    expect(component.addMemberStudentIds()).toEqual(['stu_s3_a', 'stu_s3_b']);

    component.addMemberStartDate.set('2026-06-15');
    component.addMemberDurationDays.set(30);
    component.submitAddMember();

    const addReqs = httpMock.match('/api/v1/admin/live-groups/grp_1/members');
    expect(addReqs.length).toBe(2);
    expect(addReqs.map((r) => r.request.body.student_id)).toEqual(['stu_s3_a', 'stu_s3_b']);
    addReqs.forEach((r) => r.flush({ success: true, data: {} }));

    httpMock.expectOne('/api/v1/admin/live-groups').flush(mockGroupsResponse);
    expect(component.isAddMemberModalOpen()).toBeFalse();
  });

  it('should send weekly schedule_days, schedule_time, and reminder_enabled when saving a live group', () => {
    component.openCreateGroupModal();
    component.groupName.set('مجموعة الثلاثاء والسبت');
    component.toggleGroupScheduleDay(6);
    component.toggleGroupScheduleDay(2);
    component.onGroupScheduleTimeChange('17:00');
    component.groupReminderEnabled.set(true);
    fixture.detectChanges();

    expect(component.groupScheduleLabel()).toContain('السبت');
    component.saveGroup();

    const createReq = httpMock.expectOne('/api/v1/admin/live-groups');
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body.schedule_days).toEqual([6, 2]);
    expect(createReq.request.body.schedule_time).toBe('17:00');
    expect(createReq.request.body.reminder_enabled).toBeTrue();
    createReq.flush({ success: true, data: { _id: 'grp_new' } });

    httpMock.expectOne('/api/v1/admin/live-groups').flush(mockGroupsResponse);
    expect(component.isGroupModalOpen()).toBeFalse();
  });
});
