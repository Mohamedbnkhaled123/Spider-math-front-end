import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { errorRevokeInterceptor } from './error-revoke.interceptor';

describe('errorRevokeInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(() => {
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', [
      'setPendingDeviceApproval',
      'clearSession',
      'isPendingDeviceApproval'
    ]);
    authSpy.isPendingDeviceApproval.and.returnValue(false);

    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate'], { url: '/student' });

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authSpy },
        { provide: Router, useValue: routerSpy },
        provideHttpClient(withInterceptors([errorRevokeInterceptor])),
        provideHttpClientTesting()
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('clears session and avoids pending-device redirect on ACCOUNT_SUSPENDED_423', () => {
    let caughtError: any = null;
    http.get('/api/v1/units').subscribe({
      error: (err) => (caughtError = err)
    });

    const req = httpMock.expectOne('/api/v1/units');
    req.flush(
      { success: false, error: { code: 'ACCOUNT_SUSPENDED_423', message: 'Suspended' } },
      { status: 423, statusText: 'Locked' }
    );

    expect(caughtError?.status).toBe(423);
    expect(authSpy.setPendingDeviceApproval).not.toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalledWith(['/pending-device-approval']);
    expect(authSpy.clearSession).toHaveBeenCalledWith('/login');
  });

  it('routes DEVICE_PENDING_APPROVAL_423 to pending-device-approval', () => {
    http.get('/api/v1/units').subscribe({ error: () => undefined });

    const req = httpMock.expectOne('/api/v1/units');
    req.flush(
      {
        success: false,
        error: {
          code: 'DEVICE_PENDING_APPROVAL_423',
          details: { studentId: 's1', deviceUuid: 'dev1' }
        }
      },
      { status: 423, statusText: 'Locked' }
    );

    expect(authSpy.setPendingDeviceApproval).toHaveBeenCalledWith(true, {
      studentId: 's1',
      studentCode: undefined,
      deviceUuid: 'dev1',
      pollToken: undefined
    });
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/pending-device-approval']);
  });

  it('does not clear session on 401 from exempt auth endpoints', () => {
    const exemptUrls = [
      '/api/v1/auth/parent-activate-login',
      '/api/v1/auth/admin-login',
      '/api/v1/auth/teacher-google-login',
      '/api/v1/auth/dev-device-login',
      '/api/v1/auth/dev-setup-code',
      '/api/v1/auth/teacher-setup-code',
      '/api/v1/auth/register-student-direct'
    ];

    for (const url of exemptUrls) {
      http.post(url, {}).subscribe({ error: () => undefined });
      const req = httpMock.expectOne(url);
      req.flush({ success: false }, { status: 401, statusText: 'Unauthorized' });
    }

    expect(authSpy.clearSession).not.toHaveBeenCalled();
  });
});
