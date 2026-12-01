import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ProtectedPdfCanvasComponent } from './protected-pdf-canvas.component';
import { AppIconComponent, loadExtendedIcons } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

describe('ProtectedPdfCanvasComponent', () => {
  let component: ProtectedPdfCanvasComponent;
  let fixture: ComponentFixture<ProtectedPdfCanvasComponent>;
  let httpMock: HttpTestingController;
  let langService: LangService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProtectedPdfCanvasComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProtectedPdfCanvasComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    langService = TestBed.inject(LangService);
    fixture.componentRef.setInput('lectureId', 'lec_123');
    fixture.componentRef.setInput('fileId', 'pdf_456');
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.match(() => true).forEach((req) => {
      if (!req.cancelled) {
        try {
          req.flush(new ArrayBuffer(0));
        } catch {}
      }
    });
  });

  it('should create the ProtectedPdfCanvasComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should render printer icon when print is allowed and lock icon when disallowed', async () => {
    await loadExtendedIcons();
    fixture.detectChanges();

    const getPrintIconName = () => {
      const iconDe = fixture.debugElement.query(By.css('[data-testid="pdf-print-btn"] app-icon'));
      return (iconDe?.componentInstance as AppIconComponent | undefined)?.name();
    };

    expect(getPrintIconName()).toBe('lock');

    fixture.componentRef.setInput('isPrintAllowed', true);
    fixture.detectChanges();

    expect(getPrintIconName()).toBe('printer');
    const printerSvg = fixture.nativeElement.querySelector('[data-testid="pdf-print-btn"] svg');
    expect(printerSvg?.querySelectorAll('polyline, path, rect').length).toBe(3);
  });

  it('should render language-appropriate directional chevron icons for prev and next page arrows', () => {
    const prevIcon = () => {
      const iconDe = fixture.debugElement.query(By.css('[data-testid="pdf-prev-page-btn"] app-icon'));
      return (iconDe?.componentInstance as AppIconComponent | undefined)?.name();
    };
    const nextIcon = () => {
      const iconDe = fixture.debugElement.query(By.css('[data-testid="pdf-next-page-btn"] app-icon'));
      return (iconDe?.componentInstance as AppIconComponent | undefined)?.name();
    };

    if (langService.isArabic()) {
      expect(prevIcon()).toBe('chevron-right');
      expect(nextIcon()).toBe('chevron-left');
    } else {
      expect(prevIcon()).toBe('chevron-left');
      expect(nextIcon()).toBe('chevron-right');
    }

    langService.setLanguage('en');
    fixture.detectChanges();
    expect(prevIcon()).toBe('chevron-left');
    expect(nextIcon()).toBe('chevron-right');

    langService.setLanguage('ar');
    fixture.detectChanges();
    expect(prevIcon()).toBe('chevron-right');
    expect(nextIcon()).toBe('chevron-left');
  });

  it('should render stacked vertical sheets for multi-page documents and sync page indicator on scroll and arrow click', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const viewport = compiled.querySelector('.pdf-canvas-container') as HTMLDivElement;

    // Simulate a loaded 4-page PDF stack
    component.totalPages.set(4);
    component.hasLoadedDoc.set(true);
    component.isLoading.set(false);
    fixture.detectChanges();

    const sheets = Array.from(compiled.querySelectorAll('.canvas-sheet')) as HTMLDivElement[];
    expect(sheets.length).toBe(4);
    expect(sheets.map((s) => s.getAttribute('data-page'))).toEqual(['1', '2', '3', '4']);
    expect(compiled.querySelector('[data-testid="pdf-page-indicator"]')?.textContent?.trim()).toBe('1 / 4');

    // Constrain viewport geometry and mock bounding rects to simulate vertical scrolling to page 3
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 3200 });
    spyOn(viewport, 'getBoundingClientRect').and.returnValue({
      top: 100,
      bottom: 500,
      left: 0,
      right: 400,
      width: 400,
      height: 400,
      x: 0,
      y: 100,
      toJSON: () => ({})
    } as DOMRect);

    const sheetTops = [-1500, -700, 120, 920];
    sheets.forEach((sheet, idx) => {
      spyOn(sheet, 'getBoundingClientRect').and.returnValue({
        top: sheetTops[idx],
        bottom: sheetTops[idx] + 750,
        left: 0,
        right: 400,
        width: 400,
        height: 750,
        x: 0,
        y: sheetTops[idx],
        toJSON: () => ({})
      } as DOMRect);
    });

    viewport.scrollTop = 1600;
    component.syncFromViewportScroll();
    fixture.detectChanges();

    expect(component.currentPage()).toBe(3);
    expect(compiled.querySelector('[data-testid="pdf-page-indicator"]')?.textContent?.trim()).toBe('3 / 4');

    // Clicking Next arrow scrolls viewport smoothly toward page 4 while preserving arrows
    const scrollToSpy = spyOn(viewport, 'scrollTo');
    component.nextPage();
    fixture.detectChanges();

    expect(component.currentPage()).toBe(4);
    expect(compiled.querySelector('[data-testid="pdf-page-indicator"]')?.textContent?.trim()).toBe('4 / 4');
    expect(scrollToSpy).toHaveBeenCalled();

    // Clicking Prev arrow steps back to page 3 and scrolls cleanly
    component.prevPage();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(3);
  });

  it('should adjust zoom scale on zoomIn and zoomOut', () => {
    const initial = component.zoomScale();
    expect(component.scale()).toBe(initial);
    component.zoomIn();
    expect(component.zoomScale()).toBe(initial + 0.25);
    expect(component.scale()).toBe(initial + 0.25);
    component.zoomOut();
    expect(component.zoomScale()).toBe(initial);
    expect(component.scale()).toBe(initial);
  });

  it('should enforce dir="ltr" on canvas and wrapper containers', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const container = compiled.querySelector('.pdf-canvas-container') as HTMLElement;
    const sheet = compiled.querySelector('.canvas-sheet') as HTMLElement;
    const canvas = compiled.querySelector('canvas') as HTMLCanvasElement;

    expect(container.getAttribute('dir')).toBe('ltr');
    expect(sheet.getAttribute('dir')).toBe('ltr');
    expect(canvas.getAttribute('dir')).toBe('ltr');
  });

  it('should reset zoom to 1.25 on resetZoom', () => {
    component.zoomIn();
    component.zoomIn();
    expect(component.scale()).toBe(1.75);
    component.resetZoom();
    expect(component.scale()).toBe(1.25);
  });

  it('should apply responsive fit class at default zoom (<= 1.25) and allow overflow panning when zoomed in (> 1.25)', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const viewport = compiled.querySelector('.pdf-canvas-container') as HTMLElement;
    const sheet = compiled.querySelector('.canvas-sheet') as HTMLElement;

    expect(sheet.classList.contains('pdf-canvas-fit')).toBeTrue();
    expect(viewport.classList.contains('pdf-pannable')).toBeFalse();
    expect(sheet.classList.contains('shrink-0')).toBeTrue();

    component.zoomOut();
    fixture.detectChanges();
    expect(sheet.classList.contains('pdf-canvas-fit')).toBeTrue();

    component.resetZoom();
    component.zoomIn();
    fixture.detectChanges();
    expect(component.scale()).toBe(1.5);
    expect(sheet.classList.contains('pdf-canvas-fit')).toBeFalse();
    expect(viewport.classList.contains('pdf-pannable')).toBeTrue();
  });

  it('should pan viewport scroll position when dragging with mouse while zoomed in', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const viewport = compiled.querySelector('.pdf-canvas-container') as HTMLDivElement;
    const canvas = compiled.querySelector('canvas') as HTMLCanvasElement;

    component.zoomIn();
    component.zoomIn();
    fixture.detectChanges();

    viewport.style.width = '300px';
    viewport.style.height = '300px';
    canvas.width = 1200;
    canvas.height = 1400;
    viewport.scrollLeft = 200;
    viewport.scrollTop = 150;

    component.onViewportPointerDown({
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      preventDefault: jasmine.createSpy('preventDefault')
    } as unknown as PointerEvent);
    expect(component.isPanning()).toBeTrue();

    component.onViewportPointerMove({
      pointerType: 'mouse',
      pointerId: 1,
      clientX: 40,
      clientY: 50
    } as unknown as PointerEvent);
    expect(viewport.scrollLeft).toBe(260);
    expect(viewport.scrollTop).toBe(200);

    component.onViewportPointerUp({ pointerId: 1 } as unknown as PointerEvent);
    expect(component.isPanning()).toBeFalse();
  });

  it('should zoom in when spreading two fingers and zoom out when pinching two fingers together', () => {
    const createTouchEvent = (points: Array<{ clientX: number; clientY: number }>) =>
      ({
        touches: points,
        preventDefault: jasmine.createSpy('preventDefault')
      }) as unknown as TouchEvent;

    expect(component.zoomScale()).toBe(1.25);

    // Spread two fingers apart (100px -> 160px => ~2.0x)
    component.onViewportTouchStart(createTouchEvent([{ clientX: 100, clientY: 200 }, { clientX: 200, clientY: 200 }]));
    const spreadMove = createTouchEvent([{ clientX: 70, clientY: 200 }, { clientX: 230, clientY: 200 }]);
    component.onViewportTouchMove(spreadMove);
    expect(spreadMove.preventDefault).toHaveBeenCalled();
    expect(component.zoomScale()).toBe(2.0);
    expect(component.zoomPercent()).toBe(200);
    component.onViewportTouchEnd(createTouchEvent([]));

    // Pinch two fingers together (200px -> 100px => ~1.0x)
    component.onViewportTouchStart(createTouchEvent([{ clientX: 50, clientY: 200 }, { clientX: 250, clientY: 200 }]));
    const pinchMove = createTouchEvent([{ clientX: 100, clientY: 200 }, { clientX: 200, clientY: 200 }]);
    component.onViewportTouchMove(pinchMove);
    expect(pinchMove.preventDefault).toHaveBeenCalled();
    expect(component.zoomScale()).toBe(1.0);
    expect(component.zoomPercent()).toBe(100);

    // Extreme pinch clamps safely at 0.75 (75%)
    const minMove = createTouchEvent([{ clientX: 140, clientY: 200 }, { clientX: 160, clientY: 200 }]);
    component.onViewportTouchMove(minMove);
    expect(component.zoomScale()).toBe(0.75);
    component.onViewportTouchEnd(createTouchEvent([]));
  });
});
