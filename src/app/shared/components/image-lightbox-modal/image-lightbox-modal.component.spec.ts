import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageLightboxModalComponent } from './image-lightbox-modal.component';
import { ExamQuestionCardComponent } from '../exam-question-card/exam-question-card.component';

describe('ImageLightboxModalComponent', () => {
  let fixture: ComponentFixture<ImageLightboxModalComponent>;
  let component: ImageLightboxModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageLightboxModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ImageLightboxModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should not render lightbox when imageUrl is null', () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('[data-testid="question-image-lightbox"]')).toBeNull();
  });

  it('should render lightbox above modals with z-layer-image-lightbox when imageUrl is provided', () => {
    fixture.componentRef.setInput('imageUrl', 'https://cdn.example.com/q1.webp');
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const backdrop = hostEl.querySelector('[data-testid="question-image-lightbox"]') as HTMLElement | null;
    const img = hostEl.querySelector('[data-testid="lightbox-image"]') as HTMLImageElement | null;

    expect(backdrop).toBeTruthy();
    expect(backdrop?.classList.contains('z-layer-image-lightbox')).toBeTrue();
    expect(img?.getAttribute('src')).toBe('https://cdn.example.com/q1.webp');
  });

  it('should support zoom in, zoom out, quick zoom toggle, reset, and reset zoom on URL change', () => {
    fixture.componentRef.setInput('imageUrl', 'https://cdn.example.com/q1.webp');
    fixture.detectChanges();

    expect(component.zoomLevel()).toBe(1);

    component.zoomIn();
    expect(component.zoomLevel()).toBe(1.25);

    component.toggleQuickZoom();
    expect(component.zoomLevel()).toBe(1);

    component.toggleQuickZoom();
    expect(component.zoomLevel()).toBe(1.75);

    component.zoomOut();
    expect(component.zoomLevel()).toBe(1.5);

    // Changing imageUrl resets zoom to 1
    fixture.componentRef.setInput('imageUrl', 'https://cdn.example.com/q2.webp');
    fixture.detectChanges();
    expect(component.zoomLevel()).toBe(1);

    // Clamp bounds
    for (let i = 0; i < 20; i++) component.zoomIn();
    expect(component.zoomLevel()).toBe(3);

    for (let i = 0; i < 20; i++) component.zoomOut();
    expect(component.zoomLevel()).toBe(0.5);

    component.resetZoom();
    expect(component.zoomLevel()).toBe(1);
  });

  it('should emit closed on close button click, backdrop click, and Escape key', () => {
    let closeCount = 0;
    component.closed.subscribe(() => closeCount++);

    fixture.componentRef.setInput('imageUrl', 'https://cdn.example.com/q1.webp');
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const closeBtn = hostEl.querySelector('[data-testid="lightbox-close-btn"]') as HTMLButtonElement;
    closeBtn.click();
    expect(closeCount).toBe(1);

    const backdrop = hostEl.querySelector('[data-testid="question-image-lightbox"]') as HTMLElement;
    backdrop.click();
    expect(closeCount).toBe(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeCount).toBe(3);
  });

  it('should actually expand image beyond viewport width on zoom in (shrink-0) and shrink on zoom out', async () => {
    const svgDataUrl =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#2563eb"/></svg>'
      );

    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      fixture.componentRef.setInput('imageUrl', svgDataUrl);
      fixture.detectChanges();

      const viewport = hostEl.querySelector('[data-testid="lightbox-viewport"]') as HTMLElement;
      const wrapper = hostEl.querySelector('[data-testid="lightbox-zoom-wrapper"]') as HTMLElement;
      const img = hostEl.querySelector('[data-testid="lightbox-image"]') as HTMLImageElement;
      expect(viewport).toBeTruthy();
      expect(wrapper).toBeTruthy();
      expect(img).toBeTruthy();

      // Wait for SVG data URL to finish decoding
      if (!img.complete || img.naturalWidth === 0) {
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          setTimeout(resolve, 250);
        });
      }

      // Give viewport explicit definite dimensions so layout reflects real modal sizing
      viewport.style.width = '500px';
      viewport.style.height = '400px';
      fixture.detectChanges();

      expect(wrapper.classList.contains('shrink-0')).toBeTrue();
      const baseImgWidth = img.getBoundingClientRect().width;
      expect(baseImgWidth).toBeGreaterThan(100);

      // Quick zoom to 175%: wrapper and image must genuinely expand past viewport clientWidth
      component.toggleQuickZoom();
      fixture.detectChanges();
      expect(component.zoomLevel()).toBe(1.75);
      expect(wrapper.style.width).toBe('175%');
      expect(wrapper.getBoundingClientRect().width).toBeGreaterThan(viewport.clientWidth * 1.4);
      expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth);

      // Zoom out to 50%: wrapper shrinks to 50% and image shrinks significantly below 100% width
      component.resetZoom();
      component.zoomOut();
      component.zoomOut();
      fixture.detectChanges();
      expect(component.zoomLevel()).toBe(0.5);
      expect(wrapper.style.width).toBe('50%');
      expect(img.getBoundingClientRect().width).toBeLessThan(viewport.clientWidth * 0.6);
    } finally {
      hostEl.remove();
    }
  });
});

describe('ExamQuestionCardComponent question image enlargement', () => {
  let fixture: ComponentFixture<ExamQuestionCardComponent>;
  let component: ExamQuestionCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExamQuestionCardComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ExamQuestionCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('questionId', 'q_img_1');
    fixture.componentRef.setInput('questionText', 'Find x in the diagram below');
    fixture.componentRef.setInput('questionImageUrl', 'https://cdn.example.com/triangle.webp');
    fixture.detectChanges();
  });

  it('should open enlarged lightbox when student clicks the question image and close on dismiss', () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('[data-testid="question-image-lightbox"]')).toBeNull();

    const trigger = hostEl.querySelector('[data-testid="exam-question-image-trigger"]') as HTMLButtonElement | null;
    expect(trigger).toBeTruthy();

    trigger!.click();
    fixture.detectChanges();

    expect(component.enlargedImageUrl()).toBe('https://cdn.example.com/triangle.webp');
    const lightbox = hostEl.querySelector('[data-testid="question-image-lightbox"]');
    expect(lightbox).toBeTruthy();

    const closeBtn = hostEl.querySelector('[data-testid="lightbox-close-btn"]') as HTMLButtonElement;
    closeBtn.click();
    fixture.detectChanges();

    expect(component.enlargedImageUrl()).toBeNull();
    expect(hostEl.querySelector('[data-testid="question-image-lightbox"]')).toBeNull();
  });
});
