import {
  Component,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  signal,
  input,
  output,
  model,
  inject,
  ElementRef,
  PLATFORM_ID,
  viewChild,
  effect,
  NgZone,
  OnDestroy
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import Cropper from 'cropperjs';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CropAspectRatio, ISliceResult } from './manual-image-slicer-modal.models';
import { uploadBlobToCloudinary } from '../../utils/box2d-cropper.util';

@Component({
  selector: 'app-manual-image-slicer-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './manual-image-slicer-modal.component.html',
  styleUrl: './manual-image-slicer-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ManualImageSlicerModalComponent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly ngZone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly langService = inject(LangService);

  // Inputs & Two-Way Model
  readonly isOpen = model<boolean>(false);
  readonly imageSource = input<string | HTMLCanvasElement | Blob | null>(null);
  readonly initialBox2d = input<[number, number, number, number] | null>(null);
  readonly modalTitle = input<string>('قص وتحديد السؤال');
  readonly uploadToCloudinary = input<boolean>(true);

  // Outputs
  readonly sliceSaved = output<ISliceResult>();
  readonly cancelled = output<void>();

  // ViewChild for Image target
  readonly cropperImage = viewChild<ElementRef<HTMLImageElement>>('cropperImage');

  // Signals
  readonly isCropperReady = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly currentAspectRatio = signal<CropAspectRatio>('FREE');
  readonly currentDragMode = signal<'crop' | 'move'>('crop');
  readonly approxSizeKb = signal<number>(0);
  readonly errorMessage = signal<string | null>(null);
  readonly imageSrcUrl = signal<string>('');

  private cropper: Cropper | null = null;
  private rawSourceCanvas: HTMLCanvasElement | null = null;
  private objectUrlToRevoke: string | null = null;
  private initToken = 0;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const source = this.imageSource();
      if (!isPlatformBrowser(this.platformId)) return;

      if (open && source) {
        this.prepareAndInitCropper(source);
      } else {
        this.destroyCropper();
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyCropper();
  }

  private async prepareAndInitCropper(source: string | HTMLCanvasElement | Blob): Promise<void> {
    this.cleanupObjectUrl();
    this.destroyCropper();
    // Capture token AFTER destroyCropper() (which increments initToken to cancel prior runs)
    const currentToken = ++this.initToken;
    this.rawSourceCanvas =
      source instanceof HTMLCanvasElement && source.width > 0 && source.height > 0 ? source : null;

    const stylesReadyPromise = this.ensureCropperStylesLoaded();
    this.errorMessage.set(null);
    this.isCropperReady.set(false);
    this.currentDragMode.set('crop');
    this.imageSrcUrl.set('');

    let resolvedUrl = '';
    if (source instanceof HTMLCanvasElement) {
      const objectUrl = await this.canvasToObjectUrl(source);
      if (currentToken !== this.initToken || !this.isOpen()) {
        if (objectUrl.startsWith('blob:')) URL.revokeObjectURL(objectUrl);
        return;
      }
      if (objectUrl.startsWith('blob:')) {
        this.objectUrlToRevoke = objectUrl;
      }
      resolvedUrl = objectUrl;
    } else if (source instanceof Blob) {
      this.objectUrlToRevoke = URL.createObjectURL(source);
      resolvedUrl = this.objectUrlToRevoke;
    } else if (typeof source === 'string') {
      resolvedUrl = source;
    }

    this.ngZone.run(() => {
      this.imageSrcUrl.set(resolvedUrl);
      this.cdr.markForCheck();
    });

    const immediateImgEl = this.cropperImage()?.nativeElement;
    if (immediateImgEl && resolvedUrl && immediateImgEl.getAttribute('src') !== resolvedUrl) {
      if (resolvedUrl.startsWith('http')) {
        immediateImgEl.crossOrigin = 'anonymous';
      } else {
        immediateImgEl.removeAttribute('crossorigin');
      }
      immediateImgEl.src = resolvedUrl;
    }

    await stylesReadyPromise;
    if (currentToken !== this.initToken || !this.isOpen()) return;

    // Poll image readiness outside Angular so no unnecessary CD cycles fire while waiting
    this.ngZone.runOutsideAngular(() => {
      let attempts = 0;
      const maxAttempts = 60; // 3 seconds total

      const checkAndInit = () => {
        if (currentToken !== this.initToken || !this.isOpen()) return;
        attempts++;
        const imgEl = this.cropperImage()?.nativeElement;
        if (imgEl && resolvedUrl && !imgEl.getAttribute('src')) {
          if (resolvedUrl.startsWith('http')) {
            imgEl.crossOrigin = 'anonymous';
          }
          imgEl.src = resolvedUrl;
        }
        if (!imgEl || !imgEl.complete || imgEl.naturalWidth === 0) {
          if (attempts < maxAttempts) {
            setTimeout(checkAndInit, 50);
          } else if (imgEl && imgEl.naturalWidth > 0) {
            this.initCropperInstance(currentToken);
          } else {
            this.ngZone.run(() => {
              this.errorMessage.set(
                this.langService.isArabic()
                  ? 'تعذر تحميل الصورة. أعد المحاولة.'
                  : 'Failed to load image. Retry.'
              );
              this.cdr.markForCheck();
            });
          }
          return;
        }

        this.initCropperInstance(currentToken);
      };

      setTimeout(checkAndInit, 20);
    });
  }

  private canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
    return new Promise<string>((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(canvas.toDataURL('image/png'));
        return;
      }
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(URL.createObjectURL(blob));
          } else {
            resolve(canvas.toDataURL('image/png'));
          }
        },
        'image/png'
      );
    });
  }

  private initCropperInstance(token = this.initToken): void {
    if (token !== this.initToken || !this.isOpen()) return;
    const imgEl = this.cropperImage()?.nativeElement;
    if (!imgEl) return;

    this.ngZone.runOutsideAngular(() => {
      try {
        this.cropper = new Cropper(imgEl, {
          // viewMode 0 allows free panning & zooming with breathing room around all 4 page edges
          // so questions at the very top/bottom of a page are never clipped or locked.
          viewMode: 0,
          dragMode: this.currentDragMode(),
          responsive: true,
          restore: false,
          checkCrossOrigin: true,
          rotatable: true,
          scalable: true,
          zoomable: true,
          zoomOnTouch: true,
          zoomOnWheel: true,
          autoCropArea: 0.78,
          minCropBoxWidth: 32,
          minCropBoxHeight: 24,
          initialAspectRatio: NaN,
          ready: () => {
            if (token !== this.initToken) return;
            this.fitCanvasWithBreathingRoom();
            const box = this.initialBox2d();
            if (box) {
              this.applyInitialBox2d(box);
            }
            this.ngZone.run(() => {
              this.isCropperReady.set(true);
              this.updateApproxSize();
              this.cdr.markForCheck();
            });
          }
        });
      } catch (err) {
        console.error('Failed to initialize Cropper.js:', err);
        this.ngZone.run(() => {
          this.errorMessage.set('فشل تهيئة أداة القص التفاعلية.');
          this.cdr.markForCheck();
        });
      }
    });
  }

  /**
   * Fits the page canvas inside ~88% of the cropper container so top, bottom, left, and right
   * edges always have clear breathing room and resize handles at y=0 are never clipped.
   */
  private fitCanvasWithBreathingRoom(): void {
    if (!this.cropper) return;
    if (
      typeof this.cropper.getContainerData !== 'function' ||
      typeof this.cropper.getCanvasData !== 'function' ||
      typeof this.cropper.setCanvasData !== 'function'
    ) {
      return;
    }

    const containerData = this.cropper.getContainerData();
    const canvasData = this.cropper.getCanvasData();
    if (
      !containerData ||
      !canvasData ||
      !containerData.width ||
      !containerData.height ||
      !canvasData.naturalWidth ||
      !canvasData.naturalHeight
    ) {
      return;
    }

    const fitRatio = 0.88;
    const maxWidth = containerData.width * fitRatio;
    const maxHeight = containerData.height * fitRatio;
    const scale = Math.min(maxWidth / canvasData.naturalWidth, maxHeight / canvasData.naturalHeight);
    const width = canvasData.naturalWidth * scale;
    const height = canvasData.naturalHeight * scale;
    const left = (containerData.width - width) / 2;
    const top = (containerData.height - height) / 2;

    this.cropper.setCanvasData({ left, top, width, height });
  }

  private applyInitialBox2d(box: [number, number, number, number]): void {
    if (!this.cropper) return;
    const imgData = this.cropper.getImageData();
    if (!imgData || !imgData.naturalWidth || !imgData.naturalHeight) return;

    const [ymin, xmin, ymax, xmax] = box;
    const normYmin = Math.min(ymin, ymax);
    const normYmax = Math.max(ymin, ymax);
    const normXmin = Math.min(xmin, xmax);
    const normXmax = Math.max(xmin, xmax);

    const x = Math.max(0, Math.round((normXmin / 1000) * imgData.naturalWidth));
    const y = Math.max(0, Math.round((normYmin / 1000) * imgData.naturalHeight));
    const width = Math.max(10, Math.min(imgData.naturalWidth - x, Math.round(((normXmax - normXmin) / 1000) * imgData.naturalWidth)));
    const height = Math.max(10, Math.min(imgData.naturalHeight - y, Math.round(((normYmax - normYmin) / 1000) * imgData.naturalHeight)));

    this.cropper.setData({
      x,
      y,
      width,
      height
    });
  }

  private updateApproxSize(): void {
    if (!this.cropper) return;
    try {
      const data = this.cropper.getData();
      // Rough WebP estimation at 0.85 quality (~0.12 bytes per pixel for typical math diagrams)
      const pixels = data.width * data.height;
      const estimatedKb = Math.min(150, Math.max(8, Math.round((pixels * 0.12) / 1024)));
      this.approxSizeKb.set(estimatedKb);
    } catch {
      // ignore
    }
  }

  rotateLeft(): void {
    this.cropper?.rotate(-90);
  }

  rotateRight(): void {
    this.cropper?.rotate(90);
  }

  zoomIn(): void {
    this.cropper?.zoom(0.15);
  }

  zoomOut(): void {
    this.cropper?.zoom(-0.15);
  }

  resetCrop(): void {
    this.cropper?.reset();
    this.fitCanvasWithBreathingRoom();
    const box = this.initialBox2d();
    if (box) {
      this.applyInitialBox2d(box);
    }
  }

  setDragMode(mode: 'crop' | 'move'): void {
    this.currentDragMode.set(mode);
    this.cropper?.setDragMode(mode);
  }

  setAspectRatio(ratio: CropAspectRatio): void {
    this.currentAspectRatio.set(ratio);
    if (!this.cropper) return;

    switch (ratio) {
      case '16:9':
        this.cropper.setAspectRatio(16 / 9);
        break;
      case '4:3':
        this.cropper.setAspectRatio(4 / 3);
        break;
      case '1:1':
        this.cropper.setAspectRatio(1);
        break;
      case 'FREE':
      default:
        this.cropper.setAspectRatio(NaN);
        break;
    }
  }

  async saveCrop(): Promise<void> {
    return this.saveAndConfirm();
  }

  async saveAndConfirm(): Promise<void> {
    if (!this.cropper || this.isSaving()) return;

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      this.clampCropDataToImageBounds();

      const cropData = typeof this.cropper.getData === 'function' ? this.cropper.getData() : null;
      const imgData = typeof this.cropper.getImageData === 'function' ? this.cropper.getImageData() : null;

      let croppedCanvas: HTMLCanvasElement | null = null;
      if (
        this.rawSourceCanvas &&
        cropData &&
        (cropData.rotate || 0) % 360 === 0 &&
        (cropData.scaleX ?? 1) === 1 &&
        (cropData.scaleY ?? 1) === 1 &&
        cropData.width > 0 &&
        cropData.height > 0
      ) {
        const sx = Math.max(0, Math.min(this.rawSourceCanvas.width - 1, Math.round(cropData.x)));
        const sy = Math.max(0, Math.min(this.rawSourceCanvas.height - 1, Math.round(cropData.y)));
        const sw = Math.max(1, Math.min(this.rawSourceCanvas.width - sx, Math.round(cropData.width)));
        const sh = Math.max(1, Math.min(this.rawSourceCanvas.height - sy, Math.round(cropData.height)));

        const maxDim = 1600;
        let tw = sw;
        let th = sh;
        if (Math.max(sw, sh) > maxDim) {
          const scale = maxDim / Math.max(sw, sh);
          tw = Math.max(1, Math.round(sw * scale));
          th = Math.max(1, Math.round(sh * scale));
        }

        const offscreen = document.createElement('canvas');
        offscreen.setAttribute('dir', 'ltr');
        offscreen.style.direction = 'ltr';
        offscreen.width = tw;
        offscreen.height = th;
        const offCtx = offscreen.getContext('2d');
        if (offCtx) {
          (offCtx as CanvasRenderingContext2D).direction = 'ltr';
          offCtx.fillStyle = '#ffffff';
          offCtx.fillRect(0, 0, tw, th);
          offCtx.imageSmoothingEnabled = true;
          offCtx.imageSmoothingQuality = 'high';
          offCtx.drawImage(this.rawSourceCanvas, sx, sy, sw, sh, 0, 0, tw, th);
          croppedCanvas = offscreen;
        }
      }

      if (!croppedCanvas) {
        croppedCanvas = this.cropper.getCroppedCanvas({
          maxWidth: 1600,
          maxHeight: 1600,
          fillColor: '#ffffff',
          imageSmoothingEnabled: true,
          imageSmoothingQuality: 'high'
        });
      }

      if (!croppedCanvas) {
        throw new Error('Could not retrieve cropped canvas');
      }

      croppedCanvas.setAttribute('dir', 'ltr');
      croppedCanvas.style.direction = 'ltr';
      const ctx = croppedCanvas.getContext('2d');
      if (ctx) {
        (ctx as CanvasRenderingContext2D).direction = 'ltr';
      }

      // Iterative WebP compression matching box2d-cropper.util.ts (0.85 -> 0.70 -> 0.55, <= 150KB budget)
      let quality = 0.85;
      let blob: Blob | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        blob = await new Promise<Blob | null>((resolve) => {
          croppedCanvas!.toBlob((b) => resolve(b), 'image/webp', quality);
        });
        if (blob && blob.size <= 150 * 1024) {
          break;
        }
        quality = Number((quality - 0.15).toFixed(2));
      }

      if (!blob) {
        blob = await new Promise<Blob | null>((resolve) => {
          croppedCanvas!.toBlob((b) => resolve(b), 'image/jpeg', 0.8);
        });
      }

      if (!blob) {
        throw new Error('Failed to create image blob');
      }

      const dataUrl = await this.blobToDataUrl(blob);
      const sizeKb = Math.round(blob.size / 1024);
      this.approxSizeKb.set(sizeKb);
      let finalImageUrl = dataUrl;

      // Only execute Cloudinary upload if confirmed
      if (this.uploadToCloudinary()) {
        finalImageUrl = await uploadBlobToCloudinary(blob, 'question', this.http, { maxWidth: 1600 });
      }

      // Compute normalized box_2d [ymin, xmin, ymax, xmax] (0..1000) for staging persistence
      let box_2d: [number, number, number, number] | undefined = undefined;
      if (imgData && imgData.naturalWidth > 0 && imgData.naturalHeight > 0 && cropData) {
        const ymin = Math.max(0, Math.min(1000, Math.round((cropData.y / imgData.naturalHeight) * 1000)));
        const xmin = Math.max(0, Math.min(1000, Math.round((cropData.x / imgData.naturalWidth) * 1000)));
        const ymax = Math.max(0, Math.min(1000, Math.round(((cropData.y + cropData.height) / imgData.naturalHeight) * 1000)));
        const xmax = Math.max(0, Math.min(1000, Math.round(((cropData.x + cropData.width) / imgData.naturalWidth) * 1000)));
        box_2d = [ymin, xmin, ymax, xmax];
      }

      this.sliceSaved.emit({
        imageUrl: finalImageUrl,
        blob,
        dataUrl,
        sizeKb,
        width: croppedCanvas.width,
        height: croppedCanvas.height,
        box_2d
      });

      // Close modal on successful save WITHOUT emitting cancelled
      this.isOpen.set(false);
      this.destroyCropper();
    } catch (err: any) {
      console.error('Failed to save cropped image:', err);
      this.errorMessage.set('تعذر حفظ القصاصة. أعد المحاولة.');
    } finally {
      this.isSaving.set(false);
    }
  }

  /**
   * Invoked explicitly when the user cancels or closes the dialog without saving.
   */
  cancelCrop(): void {
    this.isOpen.set(false);
    this.cancelled.emit();
    this.destroyCropper();
  }

  closeModal(): void {
    this.cancelCrop();
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('Failed to read cropped blob'));
      reader.readAsDataURL(blob);
    });
  }

  private destroyCropper(): void {
    this.initToken++;
    this.rawSourceCanvas = null;
    if (this.cropper) {
      try {
        this.cropper.destroy();
      } catch {
        // ignore
      }
      this.cropper = null;
    }
    this.isCropperReady.set(false);
    this.cleanupObjectUrl();
  }

  private clampCropDataToImageBounds(): void {
    if (
      !this.cropper ||
      typeof this.cropper.getImageData !== 'function' ||
      typeof this.cropper.getData !== 'function' ||
      typeof this.cropper.setData !== 'function'
    ) {
      return;
    }

    const imgData = this.cropper.getImageData();
    const rawData = this.cropper.getData();
    if (
      !imgData ||
      !rawData ||
      imgData.naturalWidth <= 0 ||
      imgData.naturalHeight <= 0 ||
      (rawData.rotate || 0) % 360 !== 0
    ) {
      return;
    }

    const clampedX = Math.max(0, Math.min(imgData.naturalWidth - 1, rawData.x));
    const clampedY = Math.max(0, Math.min(imgData.naturalHeight - 1, rawData.y));
    const maxW = Math.max(1, imgData.naturalWidth - clampedX);
    const maxH = Math.max(1, imgData.naturalHeight - clampedY);
    const clampedW = Math.max(1, Math.min(maxW, rawData.width + Math.min(0, rawData.x)));
    const clampedH = Math.max(1, Math.min(maxH, rawData.height + Math.min(0, rawData.y)));

    if (
      clampedX !== rawData.x ||
      clampedY !== rawData.y ||
      clampedW !== rawData.width ||
      clampedH !== rawData.height
    ) {
      this.cropper.setData({
        x: clampedX,
        y: clampedY,
        width: clampedW,
        height: clampedH
      });
    }
  }

  private ensureCropperStylesLoaded(): Promise<void> {
    if (typeof document === 'undefined') return Promise.resolve();
    const existing = document.getElementById('spider-cropper-css') as HTMLLinkElement | null;
    if (existing) {
      if (existing.sheet || existing.dataset['settled'] === '1') return Promise.resolve();
      return new Promise<void>((resolve) => {
        const settle = () => {
          clearTimeout(timer);
          existing.dataset['settled'] = '1';
          resolve();
        };
        const timer = setTimeout(settle, 600);
        existing.addEventListener('load', settle, { once: true });
        existing.addEventListener('error', settle, { once: true });
      });
    }

    return new Promise<void>((resolve) => {
      const link = document.createElement('link');
      link.id = 'spider-cropper-css';
      link.rel = 'stylesheet';
      link.href = '/cropper.min.css';
      const settle = () => {
        clearTimeout(timer);
        link.dataset['settled'] = '1';
        resolve();
      };
      const timer = setTimeout(settle, 800);
      link.onload = settle;
      link.onerror = settle;
      document.head.appendChild(link);
    });
  }

  private cleanupObjectUrl(): void {
    if (this.objectUrlToRevoke && isPlatformBrowser(this.platformId)) {
      URL.revokeObjectURL(this.objectUrlToRevoke);
      this.objectUrlToRevoke = null;
    }
  }
}
