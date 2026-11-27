import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ProtectedPdfCanvasComponent } from './protected-pdf-canvas.component';

describe('ProtectedPdfCanvasComponent', () => {
  let component: ProtectedPdfCanvasComponent;
  let fixture: ComponentFixture<ProtectedPdfCanvasComponent>;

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
    fixture.componentRef.setInput('lectureId', 'lec_123');
    fixture.componentRef.setInput('fileId', 'pdf_456');
    fixture.detectChanges();
  });

  it('should create the ProtectedPdfCanvasComponent', () => {
    expect(component).toBeTruthy();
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
});
