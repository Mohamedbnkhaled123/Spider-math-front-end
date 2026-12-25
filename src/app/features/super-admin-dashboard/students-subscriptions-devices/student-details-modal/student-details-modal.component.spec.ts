import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentDetailsModalComponent } from './student-details-modal.component';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';

describe('StudentDetailsModalComponent', () => {
  let fixture: ComponentFixture<StudentDetailsModalComponent>;
  let component: StudentDetailsModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentDetailsModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentDetailsModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should render the Units button in the pinned header with concise label and emit openSubscriptionsRequested', () => {
    const mockStudent: StudentAdminSummary = {
      id: 'st-1',
      name: 'Retal Islam',
      haCode: 'HA1023',
      email: 'retal@example.com',
      role: 'STUDENT',
      phone: '01000000000',
      parentPhone: '01000000001',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_1',
      academicTerm: 'TERM_1',
      hasActiveSubscription: true,
      subscriptionStatus: 'ACTIVE',
      totalXp: 100,
      approvedDevices: 1,
      isLocked: false,
      isArchived: false,
      isLeaderboardHidden: false
    };
    fixture.componentRef.setInput('student', mockStudent);
    const emitSpy = spyOn(component.openSubscriptionsRequested, 'emit');
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('[data-testid="student-details-header"]') as HTMLElement;
    const footer = fixture.nativeElement.querySelector('[data-testid="student-details-actions"]') as HTMLElement;
    const headerBtn = header.querySelector('[data-testid="details-manage-units-btn"]') as HTMLButtonElement | null;
    const footerBtn = footer.querySelector('[data-testid="details-manage-units-btn"]');

    expect(headerBtn).toBeTruthy();
    expect(footerBtn).toBeNull();
    expect(headerBtn!.textContent?.trim()).toMatch(/^(الوحدات|Units)$/);

    headerBtn!.click();
    expect(emitSpy).toHaveBeenCalledWith(mockStudent);
  });

  it('should hide the header Units button for parent or archived accounts', () => {
    fixture.componentRef.setInput('student', {
      id: 'pr-1',
      name: 'Parent User',
      haCode: 'PA100',
      role: 'PARENT',
      subscriptionStatus: 'ACTIVE',
      totalXp: 0,
      approvedDevices: 0,
      isArchived: false
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="details-manage-units-btn"]')).toBeNull();

    fixture.componentRef.setInput('student', {
      id: 'st-2',
      name: 'Archived Student',
      haCode: 'HA1024',
      role: 'STUDENT',
      subscriptionStatus: 'CANCELLED',
      totalXp: 0,
      approvedDevices: 0,
      isArchived: true
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="details-manage-units-btn"]')).toBeNull();
  });

  it('should render permanent delete button for active students and parent accounts and emit requestDeleteRequested', () => {
    const emitSpy = spyOn(component.requestDeleteRequested, 'emit');

    const activeStudent: StudentAdminSummary = {
      id: 'st-active',
      name: 'Active Student',
      haCode: 'HA1055',
      email: 'active@example.com',
      role: 'STUDENT',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_1',
      hasActiveSubscription: true,
      subscriptionStatus: 'ACTIVE',
      totalXp: 50,
      approvedDevices: 1,
      isLocked: false,
      isArchived: false,
      isLeaderboardHidden: false
    };
    fixture.componentRef.setInput('student', activeStudent);
    fixture.detectChanges();
    const studentDeleteBtn = fixture.nativeElement.querySelector('[data-testid="delete-student-btn"]') as HTMLButtonElement | null;
    expect(studentDeleteBtn).toBeTruthy();
    studentDeleteBtn!.click();
    expect(emitSpy).toHaveBeenCalledWith(activeStudent);

    const parentUser: StudentAdminSummary = {
      id: 'pr-del',
      name: 'Parent Delete Target',
      haCode: '—',
      email: 'parent@example.com',
      role: 'PARENT',
      curriculum: '',
      gradeLevel: '',
      hasActiveSubscription: false,
      subscriptionStatus: 'CANCELLED',
      totalXp: 0,
      approvedDevices: 0,
      isLocked: false,
      isArchived: false,
      isLeaderboardHidden: false
    };
    fixture.componentRef.setInput('student', parentUser);
    fixture.detectChanges();
    const parentDeleteBtn = fixture.nativeElement.querySelector('[data-testid="delete-parent-btn"]') as HTMLButtonElement | null;
    expect(parentDeleteBtn).toBeTruthy();
    parentDeleteBtn!.click();
    expect(emitSpy).toHaveBeenCalledWith(parentUser);
  });

  it('should allow teacher to edit and save a student parent phone number', () => {
    const mockStudent: StudentAdminSummary = {
      id: 'st-edit-parent',
      name: 'Youssef Ali',
      haCode: 'HA2040',
      email: 'youssef@example.com',
      role: 'STUDENT',
      phone: '+201011223344',
      parentPhone: '+201122334455',
      country: 'EG',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_2',
      academicTerm: 'TERM_1',
      hasActiveSubscription: true,
      subscriptionStatus: 'ACTIVE',
      totalXp: 25,
      approvedDevices: 1,
      isLocked: false,
      isArchived: false,
      isLeaderboardHidden: false
    };
    fixture.componentRef.setInput('student', mockStudent);
    const updatedSpy = spyOn(component.parentPhoneUpdated, 'emit');
    fixture.detectChanges();

    const editBtn = fixture.nativeElement.querySelector('[data-testid="edit-parent-phone-btn"]') as HTMLButtonElement;
    expect(editBtn).toBeTruthy();
    editBtn.click();
    fixture.detectChanges();

    component.editParentPhone.set('01299887766');
    const saveBtn = fixture.nativeElement.querySelector('[data-testid="save-parent-phone-btn"]') as HTMLButtonElement;
    saveBtn.click();

    const req = httpMock.expectOne('/api/v1/admin/users/students/st-edit-parent/parent-phone');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ parentPhone: '+201299887766' });
    req.flush({
      success: true,
      data: {
        studentId: 'st-edit-parent',
        parentPhone: '+201299887766',
        parent_phone: '+201299887766'
      }
    });

    expect(component.isEditingParentPhone()).toBeFalse();
    expect(updatedSpy).toHaveBeenCalledWith({
      student: mockStudent,
      parentPhone: '+201299887766'
    });
  });
});
