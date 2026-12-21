import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentRef } from '@angular/core';
import { ImageCompressorUploaderComponent } from './image-compressor-uploader.component';
import { UploadedHomeworkImage } from './image-compressor-uploader.models';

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

  it('should emit real url, sizeKb, and rotationDeg metadata on homeworkUploaded', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    const payloadBytes = new Uint8Array(48 * 1024 + 123);
    const compressedBlob = new Blob([payloadBytes], { type: 'image/webp' });
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(
      new Response(
        JSON.stringify({
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-homework/sol.webp'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const emitted: UploadedHomeworkImage[][] = [];
    component.homeworkUploaded.subscribe((items) => emitted.push(items));

    component.items.set([
      {
        id: 'img_meta_1',
        originalFile: new File([new Uint8Array(200 * 1024)], 'hw.png', { type: 'image/png' }),
        compressedBlob,
        previewUrl: '',
        originalSizeKb: 200,
        compressedSizeKb: 49,
        rotationDeg: 90,
        uploadStatus: 'PENDING'
      }
    ]);

    const uploadPromise = component.executeDirectCdnUpload();
    const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=homework');
    sigReq.flush({
      success: true,
      data: {
        signature: 'sig_123',
        timestamp: 1700000000,
        folder: 'spider-math-homework',
        apiKey: 'key_123',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });

    await uploadPromise;
    httpMock.verify();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(emitted.length).toBe(1);
    expect(emitted[0].length).toBe(1);
    expect(emitted[0][0].url).toContain('spider-math-homework/sol.webp');
    expect(emitted[0][0].sizeKb).toBe(49);
    expect(emitted[0][0].rotationDeg).toBe(90);
  });

  it('should emit plain URL string on imageUploaded for question target', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    componentRef.setInput('uploadTarget', 'question');
    fixture.detectChanges();

    spyOn(window, 'fetch').and.resolveTo(
      new Response(
        JSON.stringify({
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/q1.webp'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const emittedUrls: string[] = [];
    component.imageUploaded.subscribe((url) => emittedUrls.push(url));

    component.items.set([
      {
        id: 'img_q_1',
        originalFile: new File([new Uint8Array(10 * 1024)], 'q.png', { type: 'image/png' }),
        compressedBlob: new Blob([new Uint8Array(8 * 1024)], { type: 'image/webp' }),
        previewUrl: '',
        originalSizeKb: 10,
        compressedSizeKb: 8,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);

    const uploadPromise = component.executeDirectCdnUpload();
    const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
    sigReq.flush({
      success: true,
      data: {
        signature: 'sig_q',
        timestamp: 1700000000,
        folder: 'spider-math-questions',
        apiKey: 'key_123',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });

    await uploadPromise;
    httpMock.verify();

    expect(emittedUrls.length).toBe(1);
    expect(emittedUrls[0]).toContain('spider-math-questions/q1.webp');
  });

  it('should reject oversized HEIC through confirmAndUpload(), show jargon-free error, clear stale items, revoke URL, and not emit/upload', async () => {
    const revokeSpy = spyOn(URL, 'revokeObjectURL');
    const fetchSpy = spyOn(window, 'fetch');
    const emitted: UploadedHomeworkImage[][] = [];
    component.homeworkUploaded.subscribe((items) => emitted.push(items));

    const oversizedHeic = new File([new Uint8Array(160 * 1024)], 'huge.heic', { type: 'image/heic' });
    await component.processFiles([oversizedHeic]);
    expect(component.showClarityModal()).toBeTrue();
    const blobUrl = component.items()[0].previewUrl;

    component.toggleClarityConfirmation();
    await component.confirmAndUpload();
    fixture.detectChanges();

    expect(component.items().length).toBe(0);
    expect(component.isProcessing()).toBeFalse();
    expect(component.isUploading()).toBeFalse();
    expect(component.errorMessage()).toBe('حجم الصورة كبير جداً، يرجى اختيار صورة أوضح وأصغر حجماً.');
    expect(component.errorMessage()).not.toMatch(/WebP|KB|Cloudinary|HTTP|Base64/i);
    expect(revokeSpy).toHaveBeenCalledWith(blobUrl);
    expect(emitted.length).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should use .jpg filename extension when compressedBlob falls back to image/jpeg', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    let uploadedFilename = '';
    spyOn(window, 'fetch').and.callFake(async (_url, init) => {
      const formData = init?.body as FormData;
      const fileEntry = formData.get('file') as File;
      uploadedFilename = fileEntry?.name || '';
      return new Response(
        JSON.stringify({
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-homework/sol.jpg'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    component.items.set([
      {
        id: 'img_jpg_fallback',
        originalFile: new File([new Uint8Array(10 * 1024)], 'hw.png', { type: 'image/png' }),
        compressedBlob: new Blob([new Uint8Array(8 * 1024)], { type: 'image/jpeg' }),
        previewUrl: '',
        originalSizeKb: 10,
        compressedSizeKb: 8,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);

    const uploadPromise = component.executeDirectCdnUpload();
    const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=homework');
    sigReq.flush({
      success: true,
      data: {
        signature: 'sig_jpg',
        timestamp: 1700000000,
        folder: 'spider-math-homework',
        apiKey: 'key_123',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });

    await uploadPromise;
    httpMock.verify();
    expect(uploadedFilename.endsWith('.jpg')).toBeTrue();
  });

  it('should revoke blob preview URLs on cancelClarityModal and removeItem', () => {
    const revokeSpy = spyOn(URL, 'revokeObjectURL');
    component.items.set([
      {
        id: 'img_r1',
        originalFile: new File([''], 'r1.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:r1',
        originalSizeKb: 10,
        compressedSizeKb: 5,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      },
      {
        id: 'img_r2',
        originalFile: new File([''], 'r2.png'),
        compressedBlob: new Blob(),
        previewUrl: 'blob:r2',
        originalSizeKb: 10,
        compressedSizeKb: 5,
        rotationDeg: 0,
        uploadStatus: 'PENDING'
      }
    ]);

    component.removeItem(0);
    expect(revokeSpy).toHaveBeenCalledWith('blob:r1');
    expect(component.items().length).toBe(1);

    component.cancelClarityModal();
    expect(revokeSpy).toHaveBeenCalledWith('blob:r2');
    expect(component.items().length).toBe(0);
  });

  it('should contain zero Unicode emojis in rendered template', () => {
    const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
    expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
  });
});
