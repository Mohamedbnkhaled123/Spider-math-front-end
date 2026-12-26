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
import { CloudinaryUploadService } from '../../../core/services/cloudinary-upload.service';
import Cropper from 'cropperjs';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CropAspectRatio, ISliceResult } from './manual-image-slicer-modal.models';
import { uploadBlobToCloudinary } from '../../utils/box2d-cropper.util';
import {
  compressCroppedCanvasToBlob,
  computeAutoZoomCanvasBoxForBox2d,
  computeBreathingRoomCanvasBox,
  computeClampedCropRect,
  computeInitialBox2dRect,
  computeNormalizedBox2d,
  convertBlobToDataUrl,
  convertCanvasToObjectUrl,
  cropFromRawSourceCanvas,
  enforceMinimumScreenCropRect,
  ensureCropperCssLoaded,
  resolveCropAspectRatioValue
} from './manual-slicer-geometry.util';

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
  private readonly cloudinaryUpload = inject(CloudinaryUploadService);
  private readonly ngZone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly langService = inject(LangService);

  // Inputs & Two-Way Model
  readonly isOpen = model<boolean>(false);
  readonly imageSource = input<string | HTMLCanvasElement | Blob | null>(null);
  readonly initialBox2d = input<[number, number, number, number] | null>(null);
  readonly modalTitle = input<string>('قص وتحديد السؤال');
  readonly uploadToCloudinary = input<boolean>(true);
  readonly currentPageNumber = input<number | null>(null);
  readonly totalPages = input<number>(1);
  readonly isLoadingSource = input<boolean>(false);

  // Outputs
  readonly sliceSaved = output<ISliceResult>();
  readonly cancelled = output<void>();
  readonly pageChangeRequested = output<number>();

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
      const loading = this.isLoadingSource();
      if (!isPlatformBrowser(this.platformId)) return;

      if (!open) {
        this.destroyCropper();
        return;
      }

      if (loading) {
        this.destroyCropper();
        this.errorMessage.set(null);
        this.imageSrcUrl.set('');
        return;
      }

      if (source) {
        void this.prepareAndInitCropper(source);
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
    const currentToken = ++this.initToken;
    this.rawSourceCanvas =
      source instanceof HTMLCanvasElement && source.width > 0 && source.height > 0 ? source : null;

    const stylesReadyPromise = ensureCropperCssLoaded();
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

    this.ngZone.runOutsideAngular(() => {
      let attempts = 0;
      const maxAttempts = 60;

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

  // Thin wrapper preserved for spec contract
  private canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
    return convertCanvasToObjectUrl(canvas);
  }

  private initCropperInstance(token = this.initToken): void {
    if (token !== this.initToken || !this.isOpen()) return;
    const imgEl = this.cropperImage()?.nativeElement;
    if (!imgEl) return;

    this.ngZone.runOutsideAngular(() => {
      try {
        this.cropper = new Cropper(imgEl, {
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
          minCropBoxWidth: 10,
          minCropBoxHeight: 10,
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

  // Preserved method name for spec contract
  private fitCanvasWithBreathingRoom(): void {
    if (
      !this.cropper ||
      typeof this.cropper.getContainerData !== 'function' ||
      typeof this.cropper.getCanvasData !== 'function' ||
      typeof this.cropper.setCanvasData !== 'function'
    ) {
      return;
    }

    const box = computeBreathingRoomCanvasBox(
      this.cropper.getContainerData(),
      this.cropper.getCanvasData()
    );
    if (box) {
      this.cropper.setCanvasData(box);
    }
  }

  private applyInitialBox2d(box: [number, number, number, number]): void {
    if (!this.cropper) return;
    const imgData = this.cropper.getImageData();
    if (!imgData || !imgData.naturalWidth || !imgData.naturalHeight) return;

    if (
      typeof this.cropper.getContainerData === 'function' &&
      typeof this.cropper.getCanvasData === 'function' &&
      typeof this.cropper.setCanvasData === 'function'
    ) {
      const containerData = this.cropper.getContainerData();
      const baseCanvasData = this.cropper.getCanvasData();
      const zoomedBox = computeAutoZoomCanvasBoxForBox2d(containerData, baseCanvasData, box);
      if (zoomedBox) {
        this.cropper.setCanvasData(zoomedBox);
      }
    }

    const rawRect = computeInitialBox2dRect(box, imgData.naturalWidth, imgData.naturalHeight);
    const activeCanvas =
      typeof this.cropper.getCanvasData === 'function' ? this.cropper.getCanvasData() : null;
    const safeRect =
      activeCanvas && activeCanvas.width > 0 && activeCanvas.height > 0
        ? enforceMinimumScreenCropRect(
            rawRect,
            imgData.naturalWidth,
            imgData.naturalHeight,
            activeCanvas.width,
            activeCanvas.height,
            12,
            12
          )
        : rawRect;

    this.cropper.setData(safeRect);
  }

  requestPrevPage(): void {
    const cur = this.currentPageNumber();
    if (cur === null || cur <= 1 || this.isLoadingSource() || this.isSaving()) return;
    this.pageChangeRequested.emit(cur - 1);
  }

  requestNextPage(): void {
    const cur = this.currentPageNumber();
    const total = this.totalPages();
    if (cur === null || cur >= total || this.isLoadingSource() || this.isSaving()) return;
    this.pageChangeRequested.emit(cur + 1);
  }

  private updateApproxSize(): void {
    if (!this.cropper) return;
    try {
      const data = this.cropper.getData();
      const pixels = data.width * data.height;
      const estimatedKb = Math.min(150, Math.max(8, Math.round((pixels * 0.12) / 1024)));
      this.approxSizeKb.set(estimatedKb);
    } catch {}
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
    this.cropper?.setAspectRatio(resolveCropAspectRatioValue(ratio));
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

      let croppedCanvas =
        this.rawSourceCanvas && cropData
          ? cropFromRawSourceCanvas(this.rawSourceCanvas, cropData)
          : null;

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
      if (ctx) (ctx as CanvasRenderingContext2D).direction = 'ltr';

      const blob = await compressCroppedCanvasToBlob(croppedCanvas);
      const dataUrl = await convertBlobToDataUrl(blob);
      const sizeKb = Math.round(blob.size / 1024);
      this.approxSizeKb.set(sizeKb);

      let finalImageUrl = dataUrl;
      if (this.uploadToCloudinary()) {
        finalImageUrl = await this.cloudinaryUpload.uploadSignedBlob(blob, 'question', { maxWidth: 1600 });
      }

      this.sliceSaved.emit({
        imageUrl: finalImageUrl,
        blob,
        dataUrl,
        sizeKb,
        width: croppedCanvas.width,
        height: croppedCanvas.height,
        box_2d: computeNormalizedBox2d(cropData, imgData)
      });

      this.isOpen.set(false);
      this.destroyCropper();
    } catch (err: any) {
      console.error('Failed to save cropped image:', err);
      this.errorMessage.set('تعذر حفظ القصاصة. أعد المحاولة.');
    } finally {
      this.isSaving.set(false);
    }
  }

  cancelCrop(): void {
    this.isOpen.set(false);
    this.cancelled.emit();
    this.destroyCropper();
  }

  closeModal(): void {
    this.cancelCrop();
  }

  private destroyCropper(): void {
    this.initToken++;
    this.rawSourceCanvas = null;
    if (this.cropper) {
      try {
        this.cropper.destroy();
      } catch {}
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
    if (!imgData || !rawData) return;

    const clamped = computeClampedCropRect(rawData, imgData.naturalWidth, imgData.naturalHeight);
    if (clamped) {
      this.cropper.setData(clamped);
    }
  }

  private cleanupObjectUrl(): void {
    if (this.objectUrlToRevoke && isPlatformBrowser(this.platformId)) {
      URL.revokeObjectURL(this.objectUrlToRevoke);
      this.objectUrlToRevoke = null;
    }
  }
}
