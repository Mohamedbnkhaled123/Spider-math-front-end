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
