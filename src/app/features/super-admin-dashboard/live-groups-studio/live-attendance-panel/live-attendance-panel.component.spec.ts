import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { LiveAttendancePanelComponent } from './live-attendance-panel.component';

describe('LiveAttendancePanelComponent', () => {
  let fixture: ComponentFixture<LiveAttendancePanelComponent>;
  let component: LiveAttendancePanelComponent;
  let httpMock: HttpTestingController;
  let confirmDialog: ConfirmDialogService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LiveAttendancePanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    confirmDialog = TestBed.inject(ConfirmDialogService);
    fixture = TestBed.createComponent(LiveAttendancePanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('groups', []);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('shows delete button only when session is already saved and deletes day attendance on confirmation', async () => {
    fixture.componentRef.setInput('groups', [
      {
        id: 'grp_1',
        name: 'مجموعة السبت',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        scheduleLabel: 'سبت 5م',
        isActive: true,
        membersCount: 1,
        expiringSoonCount: 0,
        expiredCount: 0,
        members: []
      }
    ]);
    component.selectedDateKey.set('2026-12-29');
    fixture.detectChanges();

    const loadReq = httpMock.expectOne('/api/v1/admin/live-groups/grp_1/attendance?date=2026-12-29');
    loadReq.flush({
      success: true,
      data: {
        groupId: 'grp_1',
        groupName: 'مجموعة السبت',
        scheduleLabel: 'سبت 5م',
        sessionDateKey: '2026-12-29',
        isSaved: true,
        updatedAt: '2026-12-29T10:00:00Z',
        entries: [
          {
            studentId: 'stu_1',
            fullName: 'أحمد خالد',
            studentCode: 'HA100',
            status: 'PRESENT',
            note: '',
            renewalStatus: 'ACTIVE',
            daysRemaining: 20
          }
        ]
      }
    });
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('[data-testid="delete-attendance-btn"]')).toBeTruthy();

    spyOn(confirmDialog, 'confirm').and.returnValue(Promise.resolve(true));
    await component.deleteAttendance();

    const deleteReq = httpMock.expectOne(
      (r) =>
        r.method === 'DELETE' &&
        r.url === '/api/v1/admin/live-groups/grp_1/attendance' &&
        r.params.get('date') === '2026-12-29'
    );
    deleteReq.flush({ success: true, data: { deleted: true, sessionDateKey: '2026-12-29' } });

    const reloadReq = httpMock.expectOne('/api/v1/admin/live-groups/grp_1/attendance?date=2026-12-29');
    reloadReq.flush({
      success: true,
      data: {
        groupId: 'grp_1',
        groupName: 'مجموعة السبت',
        scheduleLabel: 'سبت 5م',
        sessionDateKey: '2026-12-29',
        isSaved: false,
        updatedAt: null,
        entries: []
      }
    });
    fixture.detectChanges();

    expect(component.isAlreadySaved()).toBeFalse();
    expect(hostEl.querySelector('[data-testid="delete-attendance-btn"]')).toBeFalsy();
  });
});
