import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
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
});
