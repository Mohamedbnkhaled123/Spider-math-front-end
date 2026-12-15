import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { SecurityContext } from '@angular/core';
import { provideRouter } from '@angular/router';
import katex from 'katex';

import {
  isTrustedApiRequestUrl,
  jwtDeviceInterceptor
} from '../interceptors/jwt-device.interceptor';
import { AuthService } from '../auth/auth.service';
import { DeviceFingerprintService } from '../auth/device-fingerprint.service';
import {
  buildYoutubeEmbedUrl,
  extractYoutubeVideoId,
  safeYoutubeEmbedUrl
} from '../utils/youtube-url.util';
import {
  LOCAL_PDFJS_WORKER,
  loadPdfJsLib,
  resetPdfJsLoaderCache
} from '../utils/pdfjs-loader.util';
import { renderAtomKatexHtml } from '../../shared/components/visual-math-editor/visual-math-editor.models';
import { GraphCalculatorModalComponent } from '../../shared/components/graph-calculator-modal/graph-calculator-modal.component';
import { YoutubeSolutionModalComponent } from '../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { ChildAcademicMonitorComponent } from '../../features/parent-dashboard/child-academic-monitor/child-academic-monitor.component';
import { SubmissionFeedbackViewerComponent } from '../../features/subscribed-student-dashboard/submission-feedback-viewer/submission-feedback-viewer.component';
import { InactiveDashboardComponent } from '../../features/inactive-student-portal/inactive-dashboard/inactive-dashboard.component';
import { PdfPageViewerComponent } from '../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { ProtectedPdfCanvasComponent } from '../../shared/components/protected-pdf-canvas/protected-pdf-canvas.component';

describe('Phase 1 Frontend Security Hardening (FE-H01 through FE-H05)', () => {
  describe('[FE-H01] jwtDeviceInterceptor strict API allowlist', () => {
    let http: HttpClient;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(withInterceptors([jwtDeviceInterceptor])),
          provideHttpClientTesting(),
          {
            provide: AuthService,
            useValue: { currentToken: () => 'secret-jwt-token-123' }
          },
          {
            provide: DeviceFingerprintService,
            useValue: { getExistingDeviceUuidSync: () => 'device-uuid-xyz' }
          }
        ]
      });

      http = TestBed.inject(HttpClient);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('allowlists same-origin /api paths and configured trusted HTTPS API origins only', () => {
      const origin = 'https://spider-math.com';
      expect(isTrustedApiRequestUrl('/api/v1/units', origin)).toBeTrue();
      expect(isTrustedApiRequestUrl('/api', origin)).toBeTrue();
      expect(isTrustedApiRequestUrl('/api?ping=1', origin)).toBeTrue();
      expect(isTrustedApiRequestUrl('https://spider-math.com/api/v1/auth/me', origin)).toBeTrue();
      expect(isTrustedApiRequestUrl('https://spider-math-back-end.vercel.app/api/v1/units', origin)).toBeTrue();

      // Untrusted external hosts containing /api/, protocol-relative URLs, non-API paths, HTTP downgrade
      expect(isTrustedApiRequestUrl('https://evil.com/api/v1/steal', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('//evil.com/api/v1/steal', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('https://api.cloudinary.com/v1_1/demo/image/upload', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('https://www.desmos.com/api/v1.9/calculator.js', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('http://spider-math-back-end.vercel.app/api/v1/units', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('/assets/config.json', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('/api-evil/v1/steal', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('https://spider-math.com/assets/logo.png', origin)).toBeFalse();
      expect(isTrustedApiRequestUrl('/\\evil.com/api/v1', origin)).toBeFalse();
    });

    it('attaches Authorization and X-Device-UUID to same-origin /api/... requests', () => {
      http.get('/api/v1/student/dashboard').subscribe();
      const req = httpMock.expectOne('/api/v1/student/dashboard');

      expect(req.request.headers.get('Authorization')).toBe('Bearer secret-jwt-token-123');
      expect(req.request.headers.get('X-Device-UUID')).toBe('device-uuid-xyz');
      req.flush({ ok: true });
    });

    it('withholds Authorization and X-Device-UUID from external URLs containing /api/ and protocol-relative URLs', () => {
      http.get('https://attacker.example/api/v1/exfil').subscribe();
      const externalApiReq = httpMock.expectOne('https://attacker.example/api/v1/exfil');
      expect(externalApiReq.request.headers.has('Authorization')).toBeFalse();
      expect(externalApiReq.request.headers.has('X-Device-UUID')).toBeFalse();
      externalApiReq.flush({});

      http.get('//attacker.example/api/v1/exfil').subscribe();
      const protoRelReq = httpMock.expectOne('//attacker.example/api/v1/exfil');
      expect(protoRelReq.request.headers.has('Authorization')).toBeFalse();
      expect(protoRelReq.request.headers.has('X-Device-UUID')).toBeFalse();
      protoRelReq.flush({});
    });
  });

  describe('[FE-H02] Desmos iframe sandbox isolation & MessageChannel handshake', () => {
    it('removes allow-same-origin from sandbox and completes handshake via MessageChannel + nonce', async () => {
      await TestBed.configureTestingModule({
        imports: [GraphCalculatorModalComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(GraphCalculatorModalComponent);
      const component = fixture.componentInstance;
      component.isOpen.set(true);
      fixture.detectChanges();

      const iframe = fixture.nativeElement.querySelector('iframe.desmos-host') as HTMLIFrameElement | null;
      expect(iframe).toBeTruthy();
      expect(iframe?.getAttribute('sandbox')).toBe('allow-scripts');
      expect(iframe?.getAttribute('sandbox')).not.toContain('allow-same-origin');

      let initMsg: any = null;
      let iframePort: MessagePort | null = null;
      const fakeWindow = {
        postMessage: jasmine.createSpy('postMessage').and.callFake(
          (payload: any, targetOrigin: string, transfer?: Transferable[]) => {
            initMsg = { payload, targetOrigin };
            iframePort = (transfer?.[0] as MessagePort) ?? null;
          }
        )
      };
      Object.defineProperty(iframe, 'contentWindow', {
        value: fakeWindow,
        configurable: true
      });

      // Boot signal from exact iframe.contentWindow triggers handshake once
      component.onDesmosFrameMessage({
        source: fakeWindow,
        data: { type: 'desmos:boot' }
      } as unknown as MessageEvent);
      // Calling onDesmosFrameLoad again must not clobber the active channel
      component.onDesmosFrameLoad();

      expect(fakeWindow.postMessage).toHaveBeenCalledTimes(1);
      expect(initMsg?.payload?.type).toBe('desmos:init');
      expect(typeof initMsg?.payload?.nonce).toBe('string');
      expect(iframePort).toBeTruthy();

      const presetReceived = new Promise<any>((resolve) => {
        iframePort!.onmessage = (evt: MessageEvent) => resolve(evt.data);
      });

      iframePort!.postMessage({ type: 'desmos:ready', nonce: initMsg.payload.nonce });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(component.isEngineLoading()).toBeFalse();

      component.applyPreset({ labelAr: 'خطية', labelEn: 'Linear', latex: 'y=2x+1' });
      const cmd = await presetReceived;
      expect(cmd.type).toBe('desmos:setExpression');
      expect(cmd.latex).toBe('y=2x+1');
      expect(cmd.nonce).toBe(initMsg.payload.nonce);

      iframePort!.close();
      fixture.destroy();
    });
  });

  describe('[FE-H03] PDF.js isEvalSupported: false & self-hosted patched bundle', () => {
    const originalPdfJs = (window as any).pdfjsLib;

    afterEach(() => {
      resetPdfJsLoaderCache();
      if (originalPdfJs === undefined) {
        delete (window as any).pdfjsLib;
      } else {
        (window as any).pdfjsLib = originalPdfJs;
      }
    });

    it('loads patched self-hosted pdfjs-dist (>= 4.2.67) with local .mjs worker and zero external CDN scripts', async () => {
      delete (window as any).pdfjsLib;
      resetPdfJsLoaderCache();

      const appendSpy = spyOn(document.head, 'appendChild').and.callThrough();
      const lib = await loadPdfJsLib();

      expect(lib).toBeTruthy();
      expect(typeof lib.getDocument).toBe('function');
      expect(lib.GlobalWorkerOptions.workerSrc).toBe(LOCAL_PDFJS_WORKER);
      expect(String(lib.version || '')).toMatch(/^4\.10\./);
      expect(appendSpy).not.toHaveBeenCalled();
    });

    it('PdfPageViewerComponent passes isEvalSupported: false to pdfjsLib.getDocument', async () => {
      const getDocumentSpy = jasmine.createSpy('getDocument').and.returnValue({
        promise: Promise.resolve({
          numPages: 1,
          getPage: jasmine.createSpy('getPage').and.returnValue(Promise.reject(new Error('stop'))),
          destroy: jasmine.createSpy('destroy')
        })
      });
      (window as any).pdfjsLib = {
        GlobalWorkerOptions: { workerSrc: LOCAL_PDFJS_WORKER },
        getDocument: getDocumentSpy
      };

      await TestBed.configureTestingModule({
        imports: [PdfPageViewerComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(PdfPageViewerComponent);
      fixture.componentRef.setInput('showThumbnails', false);
      fixture.detectChanges();

      const bytes = new Uint8Array([37, 80, 68, 70, 45]).buffer;
      await fixture.componentInstance.loadDocument(bytes);

      expect(getDocumentSpy).toHaveBeenCalledTimes(1);
      const callArg = getDocumentSpy.calls.mostRecent().args[0];
      expect(callArg.isEvalSupported).toBeFalse();
      fixture.destroy();
    });

    it('ProtectedPdfCanvasComponent passes isEvalSupported: false to pdfjsLib.getDocument', async () => {
      const getDocumentSpy = jasmine.createSpy('getDocument').and.returnValue({
        promise: Promise.resolve({
          numPages: 1,
          getPage: jasmine.createSpy('getPage').and.returnValue(Promise.reject(new Error('stop'))),
          destroy: jasmine.createSpy('destroy')
        })
      });
      (window as any).pdfjsLib = {
        GlobalWorkerOptions: { workerSrc: LOCAL_PDFJS_WORKER },
        getDocument: getDocumentSpy
      };

      await TestBed.configureTestingModule({
        imports: [ProtectedPdfCanvasComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      const httpMock = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(ProtectedPdfCanvasComponent);
      fixture.componentRef.setInput('lectureId', 'lec_sec_1');
      fixture.componentRef.setInput('fileId', 'file_sec_1');
      fixture.detectChanges();

      await new Promise((resolve) => setTimeout(resolve, 20));
      const pdfReq = httpMock.expectOne('/api/v1/lectures/lec_sec_1/pdf/file_sec_1/stream');
      pdfReq.flush(new Uint8Array([37, 80, 68, 70, 45]).buffer);
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(getDocumentSpy).toHaveBeenCalledTimes(1);
      const callArg = getDocumentSpy.calls.mostRecent().args[0];
      expect(callArg.isEvalSupported).toBeFalse();

      httpMock.verify();
      fixture.destroy();
    });
  });

  describe('[FE-H04] safeYoutubeEmbedUrl & component sanitization', () => {
    let sanitizer: DomSanitizer;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [
          YoutubeSolutionModalComponent,
          ChildAcademicMonitorComponent,
          SubmissionFeedbackViewerComponent,
          InactiveDashboardComponent
        ],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();
      sanitizer = TestBed.inject(DomSanitizer);
    });

    it('strictly validates 11-char YouTube IDs and rejects javascript:, data:, and spoofed hosts', () => {
      const valid = safeYoutubeEmbedUrl('https://youtu.be/AOtzdDq7vrI', sanitizer, { autoplay: false });
      expect(valid).not.toBeNull();
      const serialized = sanitizer.sanitize(SecurityContext.RESOURCE_URL, valid);
      expect(serialized).toContain('https://www.youtube-nocookie.com/embed/AOtzdDq7vrI?');

      expect(extractYoutubeVideoId('javascript:alert("youtu.be/AOtzdDq7vrI")')).toBeNull();
      expect(extractYoutubeVideoId('https://evil.com/youtu.be/AOtzdDq7vrI')).toBeNull();
      expect(buildYoutubeEmbedUrl('https://evil.com/watch?v=AOtzdDq7vrI')).toBeNull();

      expect(safeYoutubeEmbedUrl('javascript:alert(1)', sanitizer)).toBeNull();
      expect(safeYoutubeEmbedUrl('data:text/html,<script>alert(1)</script>', sanitizer)).toBeNull();
      expect(safeYoutubeEmbedUrl('https://evil.example/embed/AOtzdDq7vrI', sanitizer)).toBeNull();
      expect(safeYoutubeEmbedUrl('not-a-valid-id', sanitizer)).toBeNull();
      expect(safeYoutubeEmbedUrl('AOtzdDq7vrI/../../evil', sanitizer)).toBeNull();
    });

    it('blocks arbitrary URLs across YoutubeSolutionModal, ChildAcademicMonitor, SubmissionFeedbackViewer, and InactiveDashboard', () => {

      // 1. YoutubeSolutionModalComponent
      const modalFixture = TestBed.createComponent(YoutubeSolutionModalComponent);
      modalFixture.componentRef.setInput('isOpen', true);
      modalFixture.componentRef.setInput('url', 'https://evil.example/phishing');
      modalFixture.detectChanges();
      expect(modalFixture.componentInstance.resolvedSolution()?.embedUrl).toBeNull();
      expect(modalFixture.nativeElement.querySelector('iframe')).toBeNull();
      modalFixture.destroy();

      // 2. ChildAcademicMonitorComponent
      const parentFixture = TestBed.createComponent(ChildAcademicMonitorComponent);
      parentFixture.componentInstance.openYoutubeSolution('javascript:alert(1)');
      expect(parentFixture.componentInstance.activeInPlatformSolution()?.embedUrl).toBeNull();
      parentFixture.destroy();

      // 3. SubmissionFeedbackViewerComponent
      const feedbackFixture = TestBed.createComponent(SubmissionFeedbackViewerComponent);
      feedbackFixture.componentInstance.openInPlatformSolution('data:text/html,<h1>x</h1>');
      expect(feedbackFixture.componentInstance.activeInPlatformSolution()?.embedUrl).toBeNull();
      feedbackFixture.destroy();

      // 4. InactiveDashboardComponent
      const inactiveFixture = TestBed.createComponent(InactiveDashboardComponent);
      expect(inactiveFixture.componentInstance.getSafeVideoUrl('javascript:alert(1)')).toBeNull();
      expect(inactiveFixture.componentInstance.getSafeVideoUrl('https://evil.example/x')).toBeNull();
      expect(inactiveFixture.componentInstance.extractYoutubeId('evil/../payload')).toBe('');
      inactiveFixture.destroy();
    });
  });

  describe('[FE-H05] renderAtomKatexHtml XSS fallback escaping & trust: false', () => {
    it('passes trust: false to katex.renderToString and HTML-escapes fallback output on KaTeX exception', () => {
      const renderSpy = spyOn(katex, 'renderToString').and.callThrough();
      renderAtomKatexHtml('x^2 + 1');

      expect(renderSpy).toHaveBeenCalled();
      const opts = renderSpy.calls.mostRecent().args[1];
      expect(opts?.trust).toBeFalse();

      // Force catch fallback path with malicious HTML payload
      renderSpy.and.throwError('Simulated KaTeX failure');
      const fallbackHtml = renderAtomKatexHtml('<img src=x onerror="alert(1)"><script>evil()</script>');

      expect(fallbackHtml).toContain('&lt;img');
      expect(fallbackHtml).toContain('&lt;script&gt;');
      expect(fallbackHtml).not.toContain('<img');
      expect(fallbackHtml).not.toContain('<script');
    });
  });
});
