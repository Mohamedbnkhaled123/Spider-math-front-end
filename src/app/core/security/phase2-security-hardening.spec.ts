import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import {
  PERMISSIONS_POLICY_VALUE,
  buildServerCspDirectives,
  resolveAllowedHosts,
  resolveSafeApiProxyUrl,
  resolveStaticCacheControl,
  stripHopByHopHeaders
} from './server-security.util';
import { isSafeInternalPath, sanitizeInternalPath } from '../utils/safe-redirect.util';
import {
  resolvePlacementLoginInitState,
  resolveStudentPostAuthUrl
} from '../../features/auth/login-page/login-page.util';
import {
  DeviceFingerprintService,
  generateSecureRandomUuid
} from '../auth/device-fingerprint.service';
import { jwtDeviceInterceptor } from '../interceptors/jwt-device.interceptor';
import { AuthService } from '../auth/auth.service';
import { NotificationAlertService } from '../services/notification-alert.service';
import { NotificationsService } from '../services/notifications.service';
import { PublicDiscoveryService } from '../services/public-discovery.service';
import { UnitsSubscriptionsService } from '../services/units-subscriptions.service';
import {
  compressImageFileToWebP,
  isAllowedRasterImageFile
} from '../../shared/utils/image-compression.util';
import { HeaderNotificationsComponent } from '../../shared/components/brand-header/header-notifications/header-notifications.component';
import { StudentProfileCompletionComponent } from '../../features/guest-portal/student-profile-completion/student-profile-completion.component';
import { LandingHomeComponent } from '../../features/guest-portal/landing-home/landing-home.component';
import { InactiveDashboardComponent } from '../../features/inactive-student-portal/inactive-dashboard/inactive-dashboard.component';
import { CurriculumSelectorCardsComponent } from '../../shared/components/curriculum-selector-cards/curriculum-selector-cards.component';
import { ImageCompressorUploaderComponent } from '../../shared/components/image-compressor-uploader/image-compressor-uploader.component';

describe('Phase 2 Frontend Security Hardening (FE-H06, FE-M01, FE-M03, FE-M04, FE-M05, FE-L01, FE-L03)', () => {
  describe('[FE-H06 & FE-M04] Server allowedHosts, /api proxy, CSP, Permissions-Policy & Cache-Control', () => {
    it('never includes wildcard * in allowedHosts and restricts localhost to non-production', () => {
      const prodHosts = resolveAllowedHosts({
        nodeEnv: 'production',
        extraHosts: '*, *.evil.com, https://preview.spider-math.com/path'
      });
      expect(prodHosts).toContain('spider-math.com');
      expect(prodHosts).toContain('www.spider-math.com');
      expect(prodHosts).toContain('preview.spider-math.com');
      expect(prodHosts).not.toContain('*');
      expect(prodHosts).not.toContain('*.evil.com');
      expect(prodHosts).not.toContain('localhost');
      expect(prodHosts).not.toContain('127.0.0.1');
      expect(prodHosts).not.toContain('localhost:4200');

      const devHosts = resolveAllowedHosts({ nodeEnv: 'development' });
      expect(devHosts).toContain('localhost');
      expect(devHosts).toContain('127.0.0.1');
      expect(devHosts).toContain('localhost:4000');
      expect(devHosts).toContain('localhost:4200');
      expect(devHosts).not.toContain('*');
    });

    it('hardens /api proxy URL resolution across http/https and rejects //, backslashes, control chars, and non-api paths', () => {
      const httpsResolved = resolveSafeApiProxyUrl(
        '/api/v1/public/landing-data?lang=ar',
        'https://spider-math-back-end.vercel.app'
      );
      expect(httpsResolved?.href).toBe(
        'https://spider-math-back-end.vercel.app/api/v1/public/landing-data?lang=ar'
      );
      expect(httpsResolved?.protocol).toBe('https:');

      const httpResolved = resolveSafeApiProxyUrl('/api/v1/health', 'http://localhost:5000');
      expect(httpResolved?.href).toBe('http://localhost:5000/api/v1/health');

      expect(resolveSafeApiProxyUrl('//evil.com/api/v1/steal', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/api//evil.com/steal', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/api/v1//double', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/api\\evil.com', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/api/v1/test\r\nX-Injected: 1', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/not-api/v1', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('https://evil.com/api/v1', 'https://spider-math-back-end.vercel.app')).toBeNull();
      expect(resolveSafeApiProxyUrl('/api/v1/test', 'file:///etc/passwd')).toBeNull();
    });

    it('strips static and Connection-declared hop-by-hop headers while preserving end-to-end headers', () => {
      const cleaned = stripHopByHopHeaders({
        connection: 'keep-alive, x-custom-hop',
        'keep-alive': 'timeout=5',
        'transfer-encoding': 'chunked',
        'proxy-authorization': 'Basic secret',
        te: 'trailers',
        upgrade: 'websocket',
        'x-custom-hop': 'should-strip',
        authorization: 'Bearer jwt-token',
        'x-device-uuid': 'SM-1234',
        'content-type': 'application/json'
      });

      expect(cleaned['connection']).toBeUndefined();
      expect(cleaned['keep-alive']).toBeUndefined();
      expect(cleaned['transfer-encoding']).toBeUndefined();
      expect(cleaned['proxy-authorization']).toBeUndefined();
      expect(cleaned['te']).toBeUndefined();
      expect(cleaned['upgrade']).toBeUndefined();
      expect(cleaned['x-custom-hop']).toBeUndefined();
      expect(cleaned['authorization']).toBe('Bearer jwt-token');
      expect(cleaned['x-device-uuid']).toBe('SM-1234');
      expect(cleaned['content-type']).toBe('application/json');
    });

    it('keeps camera=(self) enabled in Permissions-Policy, allows va.vercel-scripts.com, omits localhost in production CSP, and aligns Cache-Control', () => {
      expect(PERMISSIONS_POLICY_VALUE).toBe('camera=(self), microphone=(), geolocation=()');

      const prodCsp = buildServerCspDirectives('/', true);
      expect(prodCsp).toContain('script-src');
      expect(prodCsp).toContain('https://va.vercel-scripts.com');
      expect(prodCsp).not.toContain('localhost');

      const scriptSrc = prodCsp.split('; ').find((d) => d.startsWith('script-src')) || '';
      const connectSrc = prodCsp.split('; ').find((d) => d.startsWith('connect-src')) || '';
      expect(scriptSrc).toContain('https://va.vercel-scripts.com');
      expect(connectSrc).toContain('https://va.vercel-scripts.com');

      const devCsp = buildServerCspDirectives('/', false);
      expect(devCsp).toContain('http://localhost:5000');

      expect(resolveStaticCacheControl('/dist/browser/index.html')).toBe('private, no-cache');
      expect(resolveStaticCacheControl('/dist/browser/index.csr.html')).toBe('private, no-cache');
      expect(resolveStaticCacheControl('/dist/browser/sw.js')).toBe('private, no-cache');
      expect(resolveStaticCacheControl('/dist/browser/assets/desmos-sandbox.html')).toBe(
        'private, no-cache'
      );
      expect(resolveStaticCacheControl('/dist/browser/assets/desmos-sandbox.js')).toBe(
        'public, max-age=0, must-revalidate'
      );
      expect(resolveStaticCacheControl('/dist/browser/assets/libs/pdfjs/pdf.min.mjs')).toBe(
        'public, max-age=0, must-revalidate'
      );
      expect(resolveStaticCacheControl('/dist/browser/main-ABCD1234.js')).toBe(
        'public, max-age=31536000, immutable'
      );
      expect(resolveStaticCacheControl('/dist/browser/styles-EFGH5678.css')).toBe(
        'public, max-age=31536000, immutable'
      );
      expect(resolveStaticCacheControl('/dist/browser/fonts/KaTeX_Main-Regular.woff2')).toBe(
        'public, max-age=31536000, immutable'
      );
    });
  });

  describe('[FE-M01] Open Redirect Prevention via sanitizeInternalPath', () => {
    it('allows valid internal paths and rejects //, /\\, control chars, and cross-origin URLs', () => {
      expect(sanitizeInternalPath('/')).toBe('/');
      expect(sanitizeInternalPath('/student/quizzes')).toBe('/student/quizzes');
      expect(sanitizeInternalPath('/placement-test?showResult=true&attemptId=123')).toBe(
        '/placement-test?showResult=true&attemptId=123'
      );
      expect(sanitizeInternalPath('/#testimonials')).toBe('/#testimonials');

      const maliciousUrls = [
        '//evil.com',
        '//evil.com/student',
        '///evil.com',
        '/\\evil.com',
        '\\evil.com',
        '/student\\evil',
        'https://evil.com/student',
        'http://evil.com',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        '/student\r\nSet-Cookie: a=b',
        '/student\n/evil',
        '/student\x00',
        '   ',
        '',
        null,
        undefined
      ];

      for (const bad of maliciousUrls) {
        expect(isSafeInternalPath(bad)).toBeFalse();
        expect(sanitizeInternalPath(bad, '/student')).toBe('/student');
      }

      // Unsafe fallback itself falls back to '/'
      expect(sanitizeInternalPath('//evil.com', '//also-evil.com')).toBe('/');
    });

    it('sanitizes returnUrl in resolveStudentPostAuthUrl', () => {
      expect(
        resolveStudentPostAuthUrl({
          returnUrl: '//evil.com/phish',
          isFromPlacementTest: false
        })
      ).toBe('/student');

      expect(
        resolveStudentPostAuthUrl({
          returnUrl: '/\\evil.com',
          isFromPlacementTest: true,
          placementAttemptId: '673000000000000000000111'
        })
      ).toBe('/placement-test?showResult=true&attemptId=673000000000000000000111');

      expect(
        resolveStudentPostAuthUrl({
          returnUrl: '/student/units/42?lectureId=7',
          isFromPlacementTest: false
        })
      ).toBe('/student/units/42?lectureId=7');

      // Malicious cross-origin returnUrl containing /placement-test must not trigger placement mode
      expect(
        resolvePlacementLoginInitState(
          { returnUrl: 'https://evil.com/placement-test?attemptId=123' },
          null
        ).isFromPlacementTest
      ).toBeFalse();
      expect(
        resolvePlacementLoginInitState(
          { returnUrl: '//evil.com/placement-test' },
          null
        ).isFromPlacementTest
      ).toBeFalse();
    });

    it('sanitizes returnUrl in StudentProfileCompletionComponent.goToInactivePortal()', async () => {
      await TestBed.configureTestingModule({
        imports: [StudentProfileCompletionComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const route = TestBed.inject(ActivatedRoute);
      const router = TestBed.inject(Router);
      (route as any).snapshot = {
        ...route.snapshot,
        queryParams: { returnUrl: '//evil.com/placement-test' },
        queryParamMap: convertToParamMap({ returnUrl: '//evil.com/placement-test' })
      };

      const navByUrlSpy = spyOn(router, 'navigateByUrl');
      const navSpy = spyOn(router, 'navigate');

      const fixture = TestBed.createComponent(StudentProfileCompletionComponent);
      fixture.detectChanges();
      expect(fixture.componentInstance.isPlacementReturn()).toBeFalse();
      fixture.componentInstance.goToInactivePortal();

      expect(navByUrlSpy).not.toHaveBeenCalled();
      expect(navSpy).toHaveBeenCalledWith(['/inactive-student-portal']);
      fixture.destroy();
    });

    it('sanitizes notification action URLs in NotificationAlertService and HeaderNotificationsComponent', async () => {
      await TestBed.configureTestingModule({
        imports: [HeaderNotificationsComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const alertService = TestBed.inject(NotificationAlertService);
      expect(alertService.resolveActionUrl('https://evil.com/phish')).toBe('/');
      expect(alertService.resolveActionUrl('//evil.com/phish')).toBe('/');
      expect(alertService.resolveActionUrl('/\\evil.com')).toBe('/');
      expect(alertService.resolveActionUrl('/student/quizzes')).toBe('/student/quizzes');

      const router = TestBed.inject(Router);
      const navByUrlSpy = spyOn(router, 'navigateByUrl');
      const notifSvc = TestBed.inject(NotificationsService);
      spyOn(notifSvc, 'markAsRead').and.returnValue(of(true));

      const fixture = TestBed.createComponent(HeaderNotificationsComponent);
      fixture.detectChanges();
      fixture.componentInstance.onNotificationClick({
        _id: 'n1',
        alert_category: 'GENERAL',
        title_ar: 'تنبيه',
        title_en: 'Alert',
        body_ar: 'نص',
        body_en: 'Body',
        action_url: '//evil.com/phishing',
        is_read: false,
        created_at: new Date().toISOString()
      });

      expect(navByUrlSpy).toHaveBeenCalledWith('/');
      notifSvc.ngOnDestroy();
      fixture.destroy();
    });
  });

  describe('[FE-M03] DeviceFingerprintService CSPRNG & No Static Placeholder', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('uses crypto.randomUUID() when present and falls back to crypto.getRandomValues() RFC 4122 v4 UUID', () => {
      const mockedUuid = generateSecureRandomUuid({
        randomUUID: () => '12345678-1234-4123-8123-123456789abc'
      });
      expect(mockedUuid).toBe('12345678-1234-4123-8123-123456789ABC');

      const fallbackUuid = generateSecureRandomUuid({
        getRandomValues: <T extends ArrayBufferView>(arr: T): T => {
          const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
          for (let i = 0; i < bytes.length; i++) {
            bytes[i] = i + 1;
          }
          return arr;
        }
      });
      expect(fallbackUuid).toMatch(
        /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/
      );

      expect(() => generateSecureRandomUuid({})).toThrowError();
    });

    it('never returns SM-PENDING-FINGERPRINT even if storage is empty or poisoned with legacy placeholder', () => {
      TestBed.configureTestingModule({});
      const svc = TestBed.inject(DeviceFingerprintService);

      localStorage.clear();
      const minted = svc.getExistingDeviceUuidSync();
      expect(minted).not.toBe('SM-PENDING-FINGERPRINT');
      expect(minted).toMatch(/^SM-INIT-[0-9A-F-]{36}$/);

      localStorage.setItem('spider_math_device_uuid', 'SM-PENDING-FINGERPRINT');
      const replaced = svc.getExistingDeviceUuidSync();
      expect(replaced).not.toBe('SM-PENDING-FINGERPRINT');
      expect(localStorage.getItem('spider_math_device_uuid')).toBe(replaced);
    });

    it('keeps a stable ephemeral CSPRNG UUID when localStorage.setItem throws QuotaExceededError', () => {
      localStorage.clear();
      spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');

      TestBed.configureTestingModule({});
      const svc = TestBed.inject(DeviceFingerprintService);

      const first = svc.getExistingDeviceUuidSync();
      const second = svc.getExistingDeviceUuidSync();
      expect(first).toMatch(/^SM-INIT-[0-9A-F-]{36}$/);
      expect(second).toBe(first);
    });

    it('jwtDeviceInterceptor never transmits SM-PENDING-FINGERPRINT header', () => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(withInterceptors([jwtDeviceInterceptor])),
          provideHttpClientTesting(),
          { provide: AuthService, useValue: { currentToken: () => 'real-jwt' } },
          {
            provide: DeviceFingerprintService,
            useValue: { getExistingDeviceUuidSync: () => 'SM-PENDING-FINGERPRINT' }
          }
        ]
      });

      const http = TestBed.inject(HttpClient);
      const httpMock = TestBed.inject(HttpTestingController);
      http.get('/api/v1/student/dashboard').subscribe();

      const req = httpMock.expectOne('/api/v1/student/dashboard');
      expect(req.request.headers.get('Authorization')).toBe('Bearer real-jwt');
      expect(req.request.headers.has('X-Device-UUID')).toBeFalse();
      req.flush({});
      httpMock.verify();
    });
  });

  describe('[FE-M05] No fabricated jwt_student_ fallback in StudentProfileCompletionComponent', () => {
    it('refuses to fabricate jwt_student_ token when both response token and current token are absent', async () => {
      await TestBed.configureTestingModule({
        imports: [StudentProfileCompletionComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const authService = TestBed.inject(AuthService);
      const discoveryService = TestBed.inject(PublicDiscoveryService);
      const router = TestBed.inject(Router);

      // Simulate authenticated user signal with no JWT token present
      spyOn(authService, 'isAuthenticated').and.returnValue(true);
      spyOn(authService, 'currentToken').and.returnValue(null);
      const setSessionSpy = spyOn(authService, 'setSession');
      const navSpy = spyOn(router, 'navigate');
      spyOn(discoveryService, 'completeStudentProfile').and.returnValue(
        of({
          studentHaCode: 'HA9999',
          user: { _id: 'u1', full_name: 'Student Test', email: 's@spidermath.edu', role: 'STUDENT' }
        } as any)
      );

      const fixture = TestBed.createComponent(StudentProfileCompletionComponent);
      const comp = fixture.componentInstance;
      fixture.detectChanges();

      comp.fullName.set('Ahmed Mohamed Ali');
      comp.phone.set('01012345678');
      comp.parentPhone.set('01112345678');
      comp.country.set('EG');
      comp.governorate.set('CAIRO');

      comp.submitProfile();

      expect(setSessionSpy).not.toHaveBeenCalled();
      expect(comp.issuedHaCode()).toBeNull();
      expect(comp.errorMessage()).toBeTruthy();
      expect(navSpy).toHaveBeenCalledWith(['/login']);
      fixture.destroy();
    });
  });

  describe('[FE-L01] All window.open(_blank) calls pass noopener,noreferrer', () => {
    it('passes noopener,noreferrer across LandingHome, StudentProfileCompletion, InactiveDashboard, and CurriculumSelectorCards', async () => {
      await TestBed.configureTestingModule({
        imports: [
          LandingHomeComponent,
          StudentProfileCompletionComponent,
          InactiveDashboardComponent,
          CurriculumSelectorCardsComponent
        ],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();

      const openSpy = spyOn(window, 'open');

      // 1. LandingHomeComponent
      const landingFixture = TestBed.createComponent(LandingHomeComponent);
      landingFixture.componentInstance.openWhatsAppSupport();
      expect(openSpy.calls.mostRecent().args[1]).toBe('_blank');
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');
      landingFixture.destroy();

      // 2. StudentProfileCompletionComponent
      const profileFixture = TestBed.createComponent(StudentProfileCompletionComponent);
      profileFixture.componentInstance.openWhatsAppActivation();
      expect(openSpy.calls.mostRecent().args[1]).toBe('_blank');
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');
      profileFixture.destroy();

      // 3. InactiveDashboardComponent (all 4 window.open paths)
      const unitsSvc = TestBed.inject(UnitsSubscriptionsService);
      const inactiveFixture = TestBed.createComponent(InactiveDashboardComponent);
      const inactiveComp = inactiveFixture.componentInstance;

      inactiveComp.openPlacementDiscussionWhatsApp();
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');

      inactiveComp.openGeneralWhatsAppSupport();
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');

      const subSpy = spyOn(unitsSvc, 'requestWhatsAppSubscription').and.returnValue(
        of({ whatsappUrl: 'https://wa.me/201000000000?text=ok' } as any)
      );
      inactiveComp.subscribeViaWhatsApp({ _id: 'u1', title_ar: 'الوحدة الأولى' } as any);
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');

      subSpy.and.returnValue(throwError(() => new Error('offline')));
      inactiveComp.subscribeViaWhatsApp({ _id: 'u1', title_ar: 'الوحدة الأولى' } as any);
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');
      inactiveFixture.destroy();

      // 4. CurriculumSelectorCardsComponent
      const cardsFixture = TestBed.createComponent(CurriculumSelectorCardsComponent);
      cardsFixture.componentInstance.openWhatsAppSubscription();
      expect(openSpy.calls.mostRecent().args[1]).toBe('_blank');
      expect(openSpy.calls.mostRecent().args[2]).toBe('noopener,noreferrer');
      cardsFixture.destroy();

      expect(openSpy).toHaveBeenCalledTimes(7);
    });
  });

  describe('[FE-L03 partial] Non-raster & SVG rejection in image-compression.util.ts & uploader', () => {
    it('rejects image/svg+xml, HTML, PDF, and disguised .svg files up front before creating blob URLs', async () => {
      const svgFile = new File(['<svg onload="alert(1)"></svg>'], 'diagram.svg', {
        type: 'image/svg+xml'
      });
      const htmlFile = new File(['<html></html>'], 'page.html', { type: 'text/html' });
      const disguisedSvg = new File(['<svg/>'], 'trick.svg', { type: 'image/png' });
      const validPng = new File(['png-bytes'], 'solution.png', { type: 'image/png' });
      const validJpg = new File(['jpg-bytes'], 'camera.jpg', { type: 'image/jpeg' });

      expect(isAllowedRasterImageFile(svgFile)).toBeFalse();
      expect(isAllowedRasterImageFile(htmlFile)).toBeFalse();
      expect(isAllowedRasterImageFile(disguisedSvg)).toBeFalse();
      expect(isAllowedRasterImageFile(validPng)).toBeTrue();
      expect(isAllowedRasterImageFile(validJpg)).toBeTrue();

      const createUrlSpy = spyOn(URL, 'createObjectURL');

      await expectAsync(
        compressImageFileToWebP(svgFile, { maxDimensionPx: 960 })
      ).toBeRejectedWithError(/Unsupported or non-raster image type/i);

      await expectAsync(
        compressImageFileToWebP(htmlFile, { maxDimensionPx: 960 })
      ).toBeRejectedWithError(/Unsupported or non-raster image type/i);

      await expectAsync(
        compressImageFileToWebP(disguisedSvg, { maxDimensionPx: 960 })
      ).toBeRejectedWithError(/Unsupported or non-raster image type/i);

      expect(createUrlSpy).not.toHaveBeenCalled();
    });

    it('rejects MIME-spoofed SVG payloads labeled image/png or image/heic instead of falling back to raw file', async () => {
      const spoofedPng = new File(['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'], 'spoof.png', {
        type: 'image/png'
      });
      const spoofedHeic = new File(['<svg onload="alert(1)"/>'], 'spoof.heic', {
        type: 'image/heic'
      });

      await expectAsync(
        compressImageFileToWebP(spoofedPng, { maxDimensionPx: 960 })
      ).toBeRejectedWithError(/Invalid or undecodable raster image file/i);

      await expectAsync(
        compressImageFileToWebP(spoofedHeic, { maxDimensionPx: 960 })
      ).toBeRejectedWithError(/Disguised SVG or active markup payload rejected/i);
    });

    it('blocks SVG files inside ImageCompressorUploaderComponent.processFiles without creating previews', async () => {
      await TestBed.configureTestingModule({
        imports: [ImageCompressorUploaderComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      const fixture = TestBed.createComponent(ImageCompressorUploaderComponent);
      const comp = fixture.componentInstance;
      fixture.componentRef.setInput('uploadTarget', 'homework');
      fixture.detectChanges();

      const createUrlSpy = spyOn(URL, 'createObjectURL');
      const svgFile = new File(['<svg onload="alert(1)"></svg>'], 'payload.svg', {
        type: 'image/svg+xml'
      });

      await comp.processFiles([svgFile]);

      expect(comp.items().length).toBe(0);
      expect(comp.errorMessage()).toBeTruthy();
      expect(createUrlSpy).not.toHaveBeenCalled();
      fixture.destroy();
    });
  });
});
