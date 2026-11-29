import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentRef } from '@angular/core';
import { ImageCompressorUploaderComponent } from './image-compressor-uploader.component';

describe('ImageCompressorUploaderComponent', () => {
  let component: ImageCompressorUploaderComponent;
  let componentRef: ComponentRef<ImageCompressorUploaderComponent>;
  let fixture: ComponentFixture<ImageCompressorUploaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageCompressorUploaderComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ImageCompressorUploaderComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('uploadTarget', 'homework');
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should enforce max 2 files for homework and 1 file for question', () => {
    expect(component.maxFilesAllowed()).toBe(2);

    componentRef.setInput('uploadTarget', 'question');
    fixture.detectChanges();
    expect(component.maxFilesAllowed()).toBe(1);
  });

  it('should handle 90-degree clockwise and counter-clockwise rotations', () => {
    component.items.set([
      {
        id: 'img_1',
        originalFile: new File([''], 'test.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:test',
        originalSizeKb: 100,
        compressedSizeKb: 30,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);
    component.activePreviewIndex.set(0);

    // Rotate clockwise -> 90deg
    component.rotateClockwise();
    expect(component.items()[0].rotationDeg).toBe(90);

    // Rotate clockwise -> 180deg
    component.rotateClockwise();
    expect(component.items()[0].rotationDeg).toBe(180);

    // Rotate counter-clockwise -> 90deg
    component.rotateCounterClockwise();
    expect(component.items()[0].rotationDeg).toBe(90);
  });

  it('should toggle clarity confirmation correctly', () => {
    expect(component.isClarityConfirmed()).toBeFalse();
    component.toggleClarityConfirmation();
    expect(component.isClarityConfirmed()).toBeTrue();
  });

  it('should default clearOnSuccess and showItemList to true', () => {
    expect(component.clearOnSuccess()).toBeTrue();
    expect(component.showItemList()).toBeTrue();
  });

  it('should suppress internal items grid when showItemList is false', () => {
    component.items.set([
      {
        id: 'img_1',
        originalFile: new File([''], 'test.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:test',
        originalSizeKb: 100,
        compressedSizeKb: 30,
        rotationDeg: 0,
        uploadStatus: 'SUCCESS'
      }
    ]);
    componentRef.setInput('showItemList', false);
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    const itemsGrid = hostEl.querySelector('.grid.grid-cols-1.sm\\:grid-cols-2');
    expect(itemsGrid).toBeNull();
  });

  it('should reset items and uploadProgress on clearItems', () => {
    component.items.set([
      {
        id: 'img_1',
        originalFile: new File([''], 'test.png'),
        compressedBlob: new Blob(),
        previewUrl: '',
        originalSizeKb: 100,
        compressedSizeKb: 30,
        rotationDeg: 0,
        uploadStatus: 'SUCCESS'
      }
    ]);
    component.uploadProgress.set(100);
    component.clearItems();

    expect(component.items().length).toBe(0);
    expect(component.uploadProgress()).toBe(0);
  });

  it('should revoke previous object URLs when new files are processed', async () => {
    spyOn(URL, 'revokeObjectURL');
    component.items.set([
      {
        id: 'img_prev',
        originalFile: new File([''], 'prev.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:https://test/prev-blob-123',
        originalSizeKb: 100,
        compressedSizeKb: 30,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);

    const newFile = new File(['new content'], 'new.png', { type: 'image/png' });
    await component.processFiles([newFile]);

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:https://test/prev-blob-123');
  });

  it('should clear stale items when existingImageUrl changes between questions', () => {
    componentRef.setInput('uploadTarget', 'question');
    componentRef.setInput('compact', true);
    componentRef.setInput('existingImageUrl', 'https://cdn.example.com/q8.webp');
    fixture.detectChanges();

    component.items.set([
      {
        id: 'img_q8',
        originalFile: new File([''], 'q8.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:q8',
        originalSizeKb: 50,
        compressedSizeKb: 20,
        rotationDeg: 0,
        uploadStatus: 'SUCCESS'
      }
    ]);
    expect(component.items().length).toBe(1);

    componentRef.setInput('existingImageUrl', 'https://cdn.example.com/q9.webp');
    fixture.detectChanges();
    expect(component.items().length).toBe(0);
  });

  it('should teleport Clarity Review modal directly to document.body to prevent clipping inside glass cards', () => {
    component.items.set([
      {
        id: 'img_portal_1',
        originalFile: new File([''], 'solution.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:portal-test',
        originalSizeKb: 100,
        compressedSizeKb: 30,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);
    component.activePreviewIndex.set(0);
    component.showClarityModal.set(true);
    fixture.detectChanges();

    const overlay = document.body.querySelector('[data-testid="clarity-review-modal-overlay"]') as HTMLElement | null;
    expect(overlay).toBeTruthy();
    expect(overlay?.parentElement).toBe(document.body);
    expect(overlay?.classList.contains('fixed')).toBeTrue();
    expect(overlay?.classList.contains('inset-0')).toBeTrue();
    expect(overlay?.classList.contains('z-layer-dialog')).toBeTrue();

    // Pressing Escape dismisses the modal and cleans it from document.body
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.showClarityModal()).toBeFalse();
    expect(document.body.querySelector('[data-testid="clarity-review-modal-overlay"]')).toBeNull();
  });

  it('should clean up portaled Live Camera overlay from document.body on destroy', () => {
    component.isLiveCameraOpen.set(true);
    fixture.detectChanges();

    const cameraOverlay = document.body.querySelector('[data-testid="live-camera-modal-overlay"]') as HTMLElement | null;
    expect(cameraOverlay).toBeTruthy();
    expect(cameraOverlay?.parentElement).toBe(document.body);

    fixture.destroy();
    expect(document.body.querySelector('[data-testid="live-camera-modal-overlay"]')).toBeNull();
  });

  it('should contain zero Unicode emojis in rendered template', () => {
    const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
    expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
  });
});
