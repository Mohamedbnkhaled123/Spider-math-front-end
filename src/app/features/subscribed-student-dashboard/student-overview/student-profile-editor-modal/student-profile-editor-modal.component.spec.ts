import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { StudentProfileEditorModalComponent } from './student-profile-editor-modal.component';

describe('StudentProfileEditorModalComponent', () => {
  let fixture: ComponentFixture<StudentProfileEditorModalComponent>;
  let component: StudentProfileEditorModalComponent;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [StudentProfileEditorModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(StudentProfileEditorModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
    authService.currentUser.set(null);
    localStorage.clear();
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should fetch and display fresh student and parent phone numbers when opened', () => {
    authService.setSession('jwt_student', {
      _id: 'std_1',
      full_name: 'أحمد محمد علي',
      email: 'ahmed@spidermath.edu',
      role: 'STUDENT',
      country: 'EG'
    });

    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    const getReq = httpMock.expectOne('/api/v1/auth/profile');
    expect(getReq.request.method).toBe('GET');
    getReq.flush({
      success: true,
      data: {
        user: {
          full_name: 'أحمد محمد علي',
          phone: '+201099887766',
          parent_phone: '+201122334455',
          country: 'EG',
          governorate: 'CAIRO'
        }
      }
    });
    fixture.detectChanges();

    expect(component.editPhone()).toBe('1099887766');
    expect(component.editParentPhone()).toBe('1122334455');
    expect(authService.currentUser()?.phone).toBe('+201099887766');
    expect(authService.currentUser()?.parent_phone).toBe('+201122334455');
  });

  it('should allow student to update their own phone without sending parentPhone in PATCH body', () => {
    authService.setSession('jwt_student', {
      _id: 'std_2',
      full_name: 'سارة خالد محمود',
      email: 'sara@spidermath.edu',
      role: 'STUDENT',
      phone: '+201011223344',
      parent_phone: '+201155667788',
      country: 'EG'
    });

    component.initializeFromCurrentUser();
    component.editPhone.set('01233445566');
    component.saveProfile();

    const patchReq = httpMock.expectOne('/api/v1/auth/profile');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.phone).toBe('+201233445566');
    expect('parentPhone' in patchReq.request.body).toBeFalse();
  });
});
