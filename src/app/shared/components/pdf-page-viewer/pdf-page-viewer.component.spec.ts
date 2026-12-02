import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { PdfPageViewerComponent } from './pdf-page-viewer.component';

describe('PdfPageViewerComponent', () => {
  let component: PdfPageViewerComponent;
  let fixture: ComponentFixture<PdfPageViewerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PdfPageViewerComponent],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PdfPageViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the PDF page viewer component with default state', () => {
    expect(component).toBeTruthy();
    expect(component.currentPage()).toBe(1);
    expect(component.zoomFactor()).toBe(1.0);
    expect(component.scale()).toBe(2.0);
  });

  it('should clamp zoom factor between 0.5 and 2.5', () => {
    component.zoomIn();
    expect(component.zoomFactor()).toBe(1.25);

    // Zoom out multiple times
    component.zoomOut();
    component.zoomOut();
    component.zoomOut();
    expect(component.zoomFactor()).toBe(0.5);

    component.zoomOut(); // Should not go below 0.5
    expect(component.zoomFactor()).toBe(0.5);

    component.resetZoom();
    expect(component.zoomFactor()).toBe(1.0);
  });

  it('should not navigate to page beyond totalPages or below 1', () => {
    // Total pages is 0 initially
    component.prevPage();
    expect(component.currentPage()).toBe(1);

    component.nextPage();
    expect(component.currentPage()).toBe(1);
  });

  it('should navigate correctly when totalPages is set', () => {
    component.totalPages.set(5);

    component.goToPage(3);
    expect(component.currentPage()).toBe(3);

    component.nextPage();
    expect(component.currentPage()).toBe(4);

    component.prevPage();
    expect(component.currentPage()).toBe(3);

    // Clamps to 5
    component.goToPage(10);
    expect(component.currentPage()).toBe(5);

    // Clamps to 1
    component.goToPage(0);
    expect(component.currentPage()).toBe(1);
  });

  it('should set errorMessage and emit errorOccurred when document fails to load', async () => {
    let emittedError: string | null = null;
    component.errorOccurred.subscribe((err) => {
      emittedError = err;
    });

    // Provide invalid ArrayBuffer
    const corruptedData = new ArrayBuffer(8);
    await component.loadDocument(corruptedData);

    expect(component.errorMessage()).toBeTruthy();
    expect(emittedError).toBeTruthy();
    expect(component.isLoading()).toBe(false);
  });

  it('should enforce dir="ltr" on canvas viewport, wrapper, and main canvas', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const viewport = compiled.querySelector('.viewer-canvas-viewport') as HTMLElement;
    const wrapper = compiled.querySelector('.canvas-wrapper') as HTMLElement;
    const canvas = compiled.querySelector('canvas') as HTMLCanvasElement;

    expect(viewport.getAttribute('dir')).toBe('ltr');
    expect(wrapper.getAttribute('dir')).toBe('ltr');
    expect(canvas.getAttribute('dir')).toBe('ltr');
  });

  it('should visually scale canvas-wrapper width via --pdf-zoom when zooming in, out, and resetting', () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    hostEl.style.width = '320px';
    hostEl.style.display = 'block';
    document.body.appendChild(hostEl);
    fixture.detectChanges();

    try {
      const viewport = hostEl.querySelector('.viewer-canvas-viewport') as HTMLElement;
      const wrapper = hostEl.querySelector('.canvas-wrapper') as HTMLElement;
      const canvas = hostEl.querySelector('canvas') as HTMLCanvasElement;
      canvas.width = 600;
      canvas.height = 800;

      // Viewport must not flex-center overflowing content (prevents clipped left scroll)
      expect(viewport.classList.contains('justify-center')).toBeFalse();
      expect(canvas.classList.contains('max-w-full')).toBeFalse();

      const baseWidth = wrapper.getBoundingClientRect().width;
      expect(baseWidth).toBeGreaterThan(200);
      expect(wrapper.style.getPropertyValue('--pdf-zoom').trim()).toBe('1');

      const zoomInBtn = hostEl.querySelector('button[title="تكبير"]') as HTMLButtonElement;
      const zoomOutBtn = hostEl.querySelector('button[title="تصغير"]') as HTMLButtonElement;
      const resetBtn = hostEl.querySelector('button[title="إعادة الضبط"]') as HTMLButtonElement;

      zoomInBtn.click();
      fixture.detectChanges();
      expect(component.zoomFactor()).toBe(1.25);
      expect(resetBtn.textContent?.trim()).toBe('125%');
      expect(wrapper.style.getPropertyValue('--pdf-zoom').trim()).toBe('1.25');
      expect(wrapper.style.width).toBe('125%');
      const zoomedInWidth = wrapper.getBoundingClientRect().width;
      // Account for classic scrollbar appearing on Windows when zoomed content exceeds viewport height
      expect(zoomedInWidth).toBeGreaterThan(baseWidth * 1.15);

      zoomInBtn.click();
      fixture.detectChanges();
      expect(component.zoomFactor()).toBe(1.5);
      expect(wrapper.style.width).toBe('150%');
      expect(wrapper.getBoundingClientRect().width).toBeGreaterThan(zoomedInWidth);
      expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth);

      // Zoom all the way to max 250% without degrading canvas backing dimensions
      zoomInBtn.click();
      zoomInBtn.click();
      zoomInBtn.click();
      zoomInBtn.click();
      zoomInBtn.click();
      fixture.detectChanges();
      expect(component.zoomFactor()).toBe(2.5);
      expect(zoomInBtn.disabled).toBeTrue();
      expect(wrapper.style.width).toBe('250%');
      expect(canvas.width).toBe(600);
      expect(canvas.height).toBe(800);

      resetBtn.click();
      fixture.detectChanges();
      expect(component.zoomFactor()).toBe(1.0);
      expect(wrapper.style.width).toBe('100%');
      expect(Math.abs(wrapper.getBoundingClientRect().width - baseWidth)).toBeLessThan(2);

      zoomOutBtn.click();
      zoomOutBtn.click();
      fixture.detectChanges();
      expect(component.zoomFactor()).toBe(0.5);
      expect(zoomOutBtn.disabled).toBeTrue();
      expect(wrapper.style.width).toBe('50%');
      expect(resetBtn.textContent?.trim()).toBe('50%');
      expect(wrapper.getBoundingClientRect().width).toBeLessThan(baseWidth * 0.55);
      expect(canvas.width).toBe(600);
    } finally {
      hostEl.remove();
    }
  });

  it('should coalesce rapid nextPage clicks without hanging, cancelling stale renders and emitting only the final page', async () => {
    const renderedPages: number[] = [];
    const cancelledPages: number[] = [];
    const getPageCalls: number[] = [];
    const pendingTasks = new Map<
      number,
      { resolve: () => void; reject: (err: any) => void }
    >();

    component.pageRendered.subscribe((ev) => renderedPages.push(ev.pageNumber));

    // Inject mock PDF document with controllable async page renders
    (component as any).pdfDoc = {
      numPages: 19,
      getPage: (pageNum: number) => {
        getPageCalls.push(pageNum);
        return Promise.resolve({
          getViewport: () => ({ width: 200, height: 280 }),
          render: () => {
            let resolveFn!: () => void;
            let rejectFn!: (err: any) => void;
            const promise = new Promise<void>((res, rej) => {
              resolveFn = res;
              rejectFn = rej;
            });
            pendingTasks.set(pageNum, { resolve: resolveFn, reject: rejectFn });
            return {
              promise,
              cancel: () => {
                cancelledPages.push(pageNum);
                const err = new Error('Cancelled');
                err.name = 'RenderingCancelledException';
                rejectFn(err);
              }
            };
          }
        });
      }
    };
    component.totalPages.set(19);
    component.currentPage.set(1);
    (component as any).lastAppliedInitialPage = 1;

    // Simulate rapid clicking of Next 5 times (pages 2 -> 3 -> 4 -> 5 -> 6)
    component.nextPage(); // page 2 starts immediately
    await Promise.resolve();
    component.nextPage(); // page 3 (rapid -> cancels page 2 & debounces)
    component.nextPage(); // page 4 (resets debounce)
    component.nextPage(); // page 5 (resets debounce)
    component.nextPage(); // page 6 (resets debounce)

    // UI counter immediately reflects target page 6 without bouncing back
    expect(component.currentPage()).toBe(6);

    // Even if host input echoes initialPage back to 6 (or lags behind), currentPage stays 6
    fixture.componentRef.setInput('initialPage', 6);
    fixture.detectChanges();
    expect(component.currentPage()).toBe(6);

    // Wait for trailing rapid-navigation debounce (85ms) + async getPage
    await new Promise((r) => setTimeout(r, 130));

    // Only page 2 (initial immediate click) and page 6 (final landing page) should have requested PDF pages
    expect(getPageCalls).not.toContain(3);
    expect(getPageCalls).not.toContain(4);
    expect(getPageCalls).not.toContain(5);
    expect(getPageCalls).toContain(6);

    // Resolve page 6 render
    const page6Task = pendingTasks.get(6);
    expect(page6Task).toBeTruthy();
    page6Task!.resolve();

    // Wait for toBlob + FileReader emission
    await new Promise((r) => setTimeout(r, 80));

    expect(component.isRendering()).toBeFalse();
    expect(component.currentPage()).toBe(6);
    expect(renderedPages).toEqual([6]);
  });

  it('should not bounce back to an older initialPage when navigating forward via nextPage()', () => {
    (component as any).pdfDoc = { numPages: 10, getPage: () => new Promise(() => {}) };
    component.totalPages.set(10);
    component.currentPage.set(1);
    (component as any).lastAppliedInitialPage = 1;
    fixture.componentRef.setInput('initialPage', 1);
    fixture.detectChanges();

    component.nextPage();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(2);

    component.nextPage();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(3);
  });

  it('should cancel in-flight thumbnail render on main page navigation and retry that thumbnail later', async () => {
    let thumb1Cancelled = false;
    let thumb1RenderAttempts = 0;

    (component as any).pdfDoc = {
      numPages: 2,
      getPage: (pageNum: number) =>
        Promise.resolve({
          getViewport: ({ scale }: { scale: number }) => ({
            width: Math.round(100 * scale),
            height: Math.round(140 * scale)
          }),
          render: ({ viewport }: { viewport: { width: number } }) => {
            // Thumbnail render uses scale 0.25 -> width 25; main render uses scale 2.0 -> width 200
            if (viewport.width <= 30 && pageNum === 1) {
              thumb1RenderAttempts++;
              if (thumb1RenderAttempts === 1) {
                let rejectFn!: (err: any) => void;
                const promise = new Promise<void>((_res, rej) => {
                  rejectFn = rej;
                });
                return {
                  promise,
                  cancel: () => {
                    thumb1Cancelled = true;
                    const err = new Error('Thumb cancelled');
                    err.name = 'RenderingCancelledException';
                    rejectFn(err);
                  }
                };
              }
            }
            return { promise: Promise.resolve(), cancel: () => undefined };
          }
        })
    };

    component.totalPages.set(2);
    component.currentPage.set(1);
    (component as any).lastAppliedInitialPage = 1;
    (component as any).lastNavigationAt = 0;
    const genId = ++(component as any).currentThumbnailGenId;

    // Start background thumbnail generation
    const thumbPromise = (component as any).generateThumbnails(genId);

    // Wait until thumbnail 1 render task is active
    await new Promise((r) => setTimeout(r, 40));
    expect((component as any).currentThumbnailRenderTask).toBeTruthy();

    // User clicks Next -> must immediately cancel in-flight thumbnail task
    component.nextPage();
    expect(thumb1Cancelled).toBeTrue();

    // Wait for main page render + quiet window + thumbnail retry to finish
    await new Promise((r) => setTimeout(r, 550));
    await thumbPromise;

    expect(thumb1RenderAttempts).toBe(2);
    expect(component.thumbnails().map((t) => t.pageNumber)).toEqual([1, 2]);
  });

  it('should not let a stale cached page drawDataUrlToCanvas overwrite the live canvas', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 123;
    canvas.height = 456;

    const svgDataUrl =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"></svg>');

    // Simulate a superseded render where isStale() returns true
    const drawn = await (component as any).drawDataUrlToCanvas(canvas, svgDataUrl, 50, 50, () => true);

    expect(drawn).toBeFalse();
    expect(canvas.width).toBe(123);
    expect(canvas.height).toBe(456);
  });
});
