import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { ManualImageSlicerModalComponent } from './manual-image-slicer-modal.component';

describe('ManualImageSlicerModalComponent', () => {
  let component: ManualImageSlicerModalComponent;
  let fixture: ComponentFixture<ManualImageSlicerModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManualImageSlicerModalComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ManualImageSlicerModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the manual image slicer modal component with initial state', () => {
    expect(component).toBeTruthy();
    expect(component.isOpen()).toBe(false);
    expect(component.currentAspectRatio()).toBe('FREE');
    expect(component.isSaving()).toBe(false);
    expect(component.uploadToCloudinary()).toBe(true);
  });

  it('should change aspect ratio signal when setAspectRatio is called', () => {
    component.setAspectRatio('16:9');
    expect(component.currentAspectRatio()).toBe('16:9');

    component.setAspectRatio('1:1');
    expect(component.currentAspectRatio()).toBe('1:1');

    component.setAspectRatio('FREE');
    expect(component.currentAspectRatio()).toBe('FREE');
  });

  it('should close modal and emit cancelled when cancelCrop is invoked', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });

    component.isOpen.set(true);
    expect(component.isOpen()).toBe(true);

    component.cancelCrop();
    expect(component.isOpen()).toBe(false);
    expect(cancelledEmitted).toBe(true);
  });

  it('should NOT emit cancelled when saveAndConfirm saves crop successfully', async () => {
    let cancelledEmitted = false;
    let sliceSavedEmitted = false;

    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });
    component.sliceSaved.subscribe(() => {
      sliceSavedEmitted = true;
    });

    component.isOpen.set(true);

    // Mock cropper instance
    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = 100;
    mockCanvas.height = 100;

    (component as any).cropper = {
      getCroppedCanvas: () => mockCanvas,
      destroy: () => {}
    };

    // Save with uploadToCloudinary = false (local blob mode)
    fixture.componentRef.setInput('uploadToCloudinary', false);

    await component.saveAndConfirm();

    expect(sliceSavedEmitted).toBe(true);
    expect(cancelledEmitted).toBe(false); // CRITICAL: cancelled must NOT be emitted on save!
    expect(component.isOpen()).toBe(false);
  });

  it('should default to crop drag mode and switch drag mode on cropper instance', () => {
    expect(component.currentDragMode()).toBe('crop');

    const setDragModeSpy = jasmine.createSpy('setDragMode');
    (component as any).cropper = { setDragMode: setDragModeSpy };

    component.setDragMode('move');
    expect(component.currentDragMode()).toBe('move');
    expect(setDragModeSpy).toHaveBeenCalledWith('move');

    component.setDragMode('crop');
    expect(component.currentDragMode()).toBe('crop');
    expect(setDragModeSpy).toHaveBeenCalledWith('crop');
  });

  it('should fit portrait canvas with breathing margin around all edges so top handles are not clipped', () => {
    const setCanvasDataSpy = jasmine.createSpy('setCanvasData');
    (component as any).cropper = {
      getContainerData: () => ({ width: 800, height: 500 }),
      getCanvasData: () => ({ naturalWidth: 1000, naturalHeight: 1400 }),
      setCanvasData: setCanvasDataSpy
    };

    (component as any).fitCanvasWithBreathingRoom();

    expect(setCanvasDataSpy).toHaveBeenCalled();
    const arg = setCanvasDataSpy.calls.mostRecent().args[0];
    expect(arg.height).toBeCloseTo(440, 1); // 88% of 500
    expect(arg.top).toBeCloseTo(30, 1);     // 30px breathing room at top & bottom
    expect(arg.left).toBeGreaterThan(0);
  });

  it('should clamp out-of-bounds top-of-page crop coordinates before saving', async () => {
    const setDataSpy = jasmine.createSpy('setData');
    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = 100;
    mockCanvas.height = 100;

    (component as any).cropper = {
      getImageData: () => ({ naturalWidth: 1000, naturalHeight: 1400 }),
      getData: () => ({ x: -15, y: -25, width: 300, height: 200, rotate: 0 }),
      setData: setDataSpy,
      getCroppedCanvas: () => mockCanvas,
      destroy: () => {}
    };

    component.isOpen.set(true);
    fixture.componentRef.setInput('uploadToCloudinary', false);

    await component.saveAndConfirm();

    expect(setDataSpy).toHaveBeenCalledWith({
      x: 0,
      y: 0,
      width: 285,
      height: 175
    });
  });

  it('should convert HTMLCanvasElement source via async toBlob ObjectURL without synchronous PNG encoding', async () => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 40;
    srcCanvas.height = 40;
    const toDataUrlSpy = spyOn(srcCanvas, 'toDataURL').and.callThrough();

    const url = await (component as any).canvasToObjectUrl(srcCanvas);
    expect(url.startsWith('blob:')).toBeTrue();
    expect(toDataUrlSpy).not.toHaveBeenCalled();

    if (url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  });

  it('should read dataUrl from the already-compressed blob on save without calling croppedCanvas.toDataURL', async () => {
    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = 80;
    mockCanvas.height = 80;
    const toDataUrlSpy = spyOn(mockCanvas, 'toDataURL').and.callThrough();

    let emittedDataUrl = '';
    component.sliceSaved.subscribe((res) => {
      emittedDataUrl = res.dataUrl;
    });

    (component as any).cropper = {
      getCroppedCanvas: () => mockCanvas,
      destroy: () => {}
    };

    component.isOpen.set(true);
    fixture.componentRef.setInput('uploadToCloudinary', false);

    await component.saveAndConfirm();

    expect(toDataUrlSpy).not.toHaveBeenCalled();
    expect(emittedDataUrl.startsWith('data:image/')).toBeTrue();
  });

  it('should end-to-end initialize Cropper.js and transition isCropperReady to true when opened with a canvas source (including repeat opens)', async () => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 120;
    srcCanvas.height = 160;
    const ctx = srcCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 120, 160);
      ctx.fillStyle = '#111111';
      ctx.fillRect(10, 10, 80, 30);
    }

    const waitUntilReady = async (): Promise<void> => {
      const deadline = Date.now() + 2500;
      while (!component.isCropperReady() && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 40));
        fixture.detectChanges();
      }
    };

    // First open
    fixture.componentRef.setInput('imageSource', srcCanvas);
    component.isOpen.set(true);
    fixture.detectChanges();

    await waitUntilReady();

    expect(component.errorMessage()).toBeNull();
    expect(component.isCropperReady()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.cropper-container')).toBeTruthy();

    // Close and reopen to verify initToken lifecycle across multiple sessions
    component.cancelCrop();
    fixture.detectChanges();
    expect(component.isCropperReady()).toBeFalse();

    component.isOpen.set(true);
    fixture.detectChanges();

    await waitUntilReady();

    expect(component.errorMessage()).toBeNull();
    expect(component.isCropperReady()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.cropper-container')).toBeTruthy();
  });

  it('should encode canvasToObjectUrl losslessly as image/png', async () => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 40;
    srcCanvas.height = 40;
    const toBlobSpy = spyOn(srcCanvas, 'toBlob').and.callThrough();

    const url = await (component as any).canvasToObjectUrl(srcCanvas);
    expect(url.startsWith('blob:')).toBeTrue();
    expect(toBlobSpy).toHaveBeenCalled();
    expect(toBlobSpy.calls.mostRecent().args[1]).toBe('image/png');

    if (url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  });

  it('should crop directly from rawSourceCanvas at 1:1 native resolution up to 1600px without calling getCroppedCanvas', async () => {
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = 1600;
    rawCanvas.height = 1600;
    const rawCtx = rawCanvas.getContext('2d');
    if (rawCtx) {
      rawCtx.fillStyle = '#0f172a';
      rawCtx.fillRect(100, 120, 1200, 900);
    }

    const getCroppedSpy = jasmine.createSpy('getCroppedCanvas');
    (component as any).rawSourceCanvas = rawCanvas;
    (component as any).cropper = {
      getImageData: () => ({ naturalWidth: 1600, naturalHeight: 1600 }),
      getData: () => ({ x: 100.4, y: 119.6, width: 1200.2, height: 899.8, rotate: 0, scaleX: 1, scaleY: 1 }),
      setData: jasmine.createSpy('setData'),
      getCroppedCanvas: getCroppedSpy,
      destroy: () => {}
    };

    let saved: any = null;
    component.sliceSaved.subscribe((res) => (saved = res));

    component.isOpen.set(true);
    fixture.componentRef.setInput('uploadToCloudinary', false);

    await component.saveAndConfirm();

    expect(getCroppedSpy).not.toHaveBeenCalled();
    expect(saved).toBeTruthy();
    expect(saved.width).toBe(1200);
    expect(saved.height).toBe(900);
    expect(saved.box_2d).toBeDefined();
  });

  it('should proportionally cap rawSourceCanvas fast-path crops exceeding 1600px and fall back to getCroppedCanvas when rotated', async () => {
    const largeCanvas = document.createElement('canvas');
    largeCanvas.width = 2600;
    largeCanvas.height = 1400;

    const getCroppedSpy = jasmine.createSpy('getCroppedCanvas').and.callFake(() => {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 800;
      return c;
    });

    (component as any).rawSourceCanvas = largeCanvas;
    (component as any).cropper = {
      getImageData: () => ({ naturalWidth: 2600, naturalHeight: 1400 }),
      getData: () => ({ x: 0, y: 0, width: 2400, height: 1200, rotate: 0, scaleX: 1, scaleY: 1 }),
      setData: jasmine.createSpy('setData'),
      getCroppedCanvas: getCroppedSpy,
      destroy: () => {}
    };

    let saved: any = null;
    const sub = component.sliceSaved.subscribe((res) => (saved = res));

    component.isOpen.set(true);
    fixture.componentRef.setInput('uploadToCloudinary', false);
    await component.saveAndConfirm();

    expect(getCroppedSpy).not.toHaveBeenCalled();
    expect(saved.width).toBe(1600);
    expect(saved.height).toBe(800);

    // Rotated crop must fall back to cropper.getCroppedCanvas with maxWidth/maxHeight 1600
    (component as any).rawSourceCanvas = largeCanvas;
    (component as any).cropper = {
      getImageData: () => ({ naturalWidth: 2600, naturalHeight: 1400 }),
      getData: () => ({ x: 0, y: 0, width: 1200, height: 800, rotate: 90, scaleX: 1, scaleY: 1 }),
      setData: jasmine.createSpy('setData'),
      getCroppedCanvas: getCroppedSpy,
      destroy: () => {}
    };

    component.isOpen.set(true);
    await component.saveAndConfirm();

    expect(getCroppedSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        maxWidth: 1600,
        maxHeight: 1600,
        fillColor: '#ffffff'
      })
    );
    sub.unsubscribe();
  });

  it('should use 0.85 -> 0.70 -> 0.55 WebP compression steps up to 150KB and upload manual crops with maxWidth 1600', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    const qualitiesTried: Array<{ mime: string; quality: number }> = [];

    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = 400;
    mockCanvas.height = 300;
    spyOn(mockCanvas, 'toBlob').and.callFake((cb: BlobCallback, type?: string, quality?: any) => {
      qualitiesTried.push({ mime: type || '', quality });
      const sizeBytes = qualitiesTried.length < 3 ? 160 * 1024 : 120 * 1024;
      cb(new Blob([new Uint8Array(sizeBytes)], { type: type || 'image/webp' }));
    });

    spyOn(window, 'fetch').and.resolveTo(
      new Response(
        JSON.stringify({
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v123/spider/manual.webp'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    let saved: any = null;
    component.sliceSaved.subscribe((res) => (saved = res));
    (component as any).cropper = {
      getCroppedCanvas: () => mockCanvas,
      destroy: () => {}
    };

    component.isOpen.set(true);
    fixture.componentRef.setInput('uploadToCloudinary', true);

    const savePromise = component.saveAndConfirm();
    await new Promise((r) => setTimeout(r, 20));

    const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
    sigReq.flush({
      success: true,
      data: {
        signature: 'sig_manual',
        timestamp: 1700000002,
        folder: 'questions',
        apiKey: 'k_manual',
        cloudName: 'demo',
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
      }
    });

    await savePromise;

    expect(qualitiesTried).toEqual([
      { mime: 'image/webp', quality: 0.85 },
      { mime: 'image/webp', quality: 0.7 },
      { mime: 'image/webp', quality: 0.55 }
    ]);
    expect(saved.imageUrl).toContain('w_1600,c_limit');
    httpMock.verify();
  });
});
