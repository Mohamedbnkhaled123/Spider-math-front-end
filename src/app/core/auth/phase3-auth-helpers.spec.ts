import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { mapRawAuthUserToDto } from './auth-user-mapper.util';
import { DeviceApprovalPollerService } from './device-approval-poller.service';

describe('Phase 3 Core Auth Utilities & DeviceApprovalPollerService', () => {
  describe('auth-user-mapper.util', () => {
    it('maps camelCase and snake_case backend user payloads into canonical IUserDto', () => {
      const mapped = mapRawAuthUserToDto({
        id: 'u_101',
        studentCode: 'HA-1234',
        fullName: 'أحمد محمود',
        email: 'ahmed@spidermath.edu',
        parentPhone: '01099887766',
        avatarUrl: 'https://cdn.example/a.webp',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1',
        totalXp: 250,
        has_active_subscription: true
      });

      expect(mapped._id).toBe('u_101');
      expect(mapped.student_ha_code).toBe('HA-1234');
      expect(mapped.full_name).toBe('أحمد محمود');
      expect(mapped.parent_phone).toBe('01099887766');
      expect(mapped.avatar_url).toBe('https://cdn.example/a.webp');
      expect(mapped.avatarUrl).toBe('https://cdn.example/a.webp');
      expect(mapped.role).toBe('STUDENT');
      expect(mapped.grade_level).toBe('SEC_3');
      expect(mapped.academic_term).toBe('TERM_1');
      expect(mapped.total_xp).toBe(250);
      expect(mapped.has_active_subscription).toBeTrue();
    });

    it('honors fallbackAvatarUrl, defaultCountry, defaultTotalXp, and forceActiveSubscription options', () => {
      const mapped = mapRawAuthUserToDto(
        { _id: 'u_202', full_name: 'سارة', email: 'sara@test.edu', has_active_subscription: false },
        {
          defaultCountry: 'EG',
          defaultTotalXp: 50,
          fallbackAvatarUrl: 'https://local/avatar.png',
          forceActiveSubscription: true
        }
      );

      expect(mapped.country).toBe('EG');
      expect(mapped.total_xp).toBe(50);
      expect(mapped.avatar_url).toBe('https://local/avatar.png');
      expect(mapped.avatarUrl).toBe('https://local/avatar.png');
      expect(mapped.has_active_subscription).toBeTrue();
    });

    it('safely handles null/empty payloads and studentHaCode camelCase variant without throwing', () => {
      const mapped = mapRawAuthUserToDto(null);
      expect(mapped._id).toBe('');
      expect(mapped.role).toBe('STUDENT');
      expect(mapped.total_xp).toBe(0);

      const camelHa = mapRawAuthUserToDto({ _id: 'u_303', studentHaCode: 'HA-9999' });
      expect(camelHa.student_ha_code).toBe('HA-9999');
    });
  });

  describe('DeviceApprovalPollerService', () => {
    let poller: DeviceApprovalPollerService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      poller = TestBed.inject(DeviceApprovalPollerService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('checkOnce sends X-Device-UUID header and query params to /api/v1/auth/device-status', () => {
      let result: any;
      poller
        .checkOnce({ deviceUuid: 'dev_uuid_999', studentId: 'std_1', studentCode: 'HA-555' })
        .subscribe((res) => (result = res));

      const req = httpMock.expectOne((r) => r.url === '/api/v1/auth/device-status');
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('X-Device-UUID')).toBe('dev_uuid_999');
      expect(req.request.params.get('studentId')).toBe('std_1');
      expect(req.request.params.get('studentCode')).toBe('HA-555');

      req.flush({
        success: true,
        data: {
          isApproved: true,
          token: 'jwt_approved',
          user: { _id: 'std_1', full_name: 'Student', email: 's@test.edu', role: 'STUDENT' }
        }
      });

      expect(result.isApproved).toBeTrue();
      expect(result.token).toBe('jwt_approved');
    });

    it('checkOnce degrades gracefully to failed=true on HTTP error instead of throwing', () => {
      let result: any;
      poller.checkOnce({ deviceUuid: 'dev_err' }).subscribe((res) => (result = res));

      const req = httpMock.expectOne((r) => r.url === '/api/v1/auth/device-status');
      req.flush('Offline', { status: 503, statusText: 'Service Unavailable' });

      expect(result.isApproved).toBeFalse();
      expect(result.failed).toBeTrue();
    });

    it('startPolling polls on interval, invokes onApproved once approved, and automatically stops polling', fakeAsync(() => {
      const onApproved = jasmine.createSpy('onApproved');
      const onPending = jasmine.createSpy('onPending');

      const handle = poller.startPolling({
        intervalMs: 4000,
        context: { deviceUuid: 'dev_poll_1' },
        onApproved,
        onPending
      });

      tick(4000);
      httpMock
        .expectOne((r) => r.url === '/api/v1/auth/device-status')
        .flush({ success: true, data: { isApproved: false } });
      expect(onPending).toHaveBeenCalledTimes(1);
      expect(onApproved).not.toHaveBeenCalled();

      tick(4000);
      httpMock.expectOne((r) => r.url === '/api/v1/auth/device-status').flush({
        success: true,
        data: { isApproved: true, token: 'tok_ok' }
      });
      expect(onApproved).toHaveBeenCalledTimes(1);

      // Subsequent ticks must not issue further HTTP calls because poller auto-stopped
      tick(12000);
      httpMock.expectNone((r) => r.url === '/api/v1/auth/device-status');
      handle.stop();
    }));

    it('prevents overlapping concurrent requests and cancels in-flight HTTP subscription on stop()', fakeAsync(() => {
      const onApproved = jasmine.createSpy('onApproved');
      const handle = poller.startPolling({
        intervalMs: 4000,
        context: { deviceUuid: 'dev_overlap' },
        onApproved
      });

      tick(4000);
      // Do not flush first request yet; advance another interval tick
      tick(4000);
      const pending = httpMock.match((r) => r.url === '/api/v1/auth/device-status');
      expect(pending.length).toBe(1);

      // Stopping must cancel the in-flight request
      handle.stop();
      expect(pending[0].cancelled).toBeTrue();
      expect(onApproved).not.toHaveBeenCalled();
    }));
  });
});
