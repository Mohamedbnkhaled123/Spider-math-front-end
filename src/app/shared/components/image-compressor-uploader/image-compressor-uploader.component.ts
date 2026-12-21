import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  HostListener,
  input,
  output,
  signal,
  computed,
  effect,
  untracked,
  viewChild,
  inject,
  PLATFORM_ID,
  OnDestroy
} from '@angular/core';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  CompressedImageItem,
  UploadTarget,
  UploadedHomeworkImage
} from './image-compressor-uploader.models';
import {
  fetchCloudinaryUploadSignature,
  uploadBlobWithCloudinarySignature
} from '../../../core/utils/cloudinary-upload.util';
import {
  calculateImageSizeKb,
  captureVideoFrameToFile,
  compressImageFileToWebP,
  isAllowedRasterImageFile,
  revokeBlobPreviewUrls
} from '../../utils/image-compression.util';

@Component({
  selector: 'app-image-compressor-uploader',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './image-compressor-uploader.component.html',
  styleUrls: ['./image-compressor-uploader.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.compact]': 'compact()'
  }
})
export class ImageCompressorUploaderComponent implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);
  readonly langService = inject(LangService);

  // Portaled modal overlay refs (teleported to document.body to escape card overflow/backdrop-filter clipping)
  readonly clarityModalOverlay = viewChild<ElementRef<HTMLElement>>('clarityModalOverlay');
  readonly liveCameraOverlay = viewChild<ElementRef<HTMLElement>>('liveCameraOverlay');
  private attachedClarityOverlay: HTMLElement | null = null;
  private attachedCameraOverlay: HTMLElement | null = null;

  // Inputs
  readonly uploadTarget = input.required<UploadTarget>();
  readonly existingImageUrl = input<string | null>(null);
  readonly signatureUrl = input<string | null>(null);
  readonly buttonLabel = input<string>();
  readonly compact = input<boolean>(false);
  readonly clearOnSuccess = input<boolean>(true);
  readonly showItemList = input<boolean>(true);

  // Outputs
  readonly imageUploaded = output<string>();
  readonly homeworkUploaded = output<UploadedHomeworkImage[]>();

  // State Signals
  readonly items = signal<CompressedImageItem[]>([]);
  readonly isProcessing = signal<boolean>(false);
  readonly isUploading = signal<boolean>(false);
  readonly uploadProgress = signal<number>(0);
  readonly errorMessage = signal<string | null>(null);

  // Homework Clarity Confirmation Modal State
  readonly showClarityModal = signal<boolean>(false);
  readonly activePreviewIndex = signal<number>(0);
  readonly isClarityConfirmed = signal<boolean>(false);

  readonly activePreviewItem = computed(() => this.items()[this.activePreviewIndex()] || null);
  readonly maxFilesAllowed = computed(() => (this.uploadTarget() === 'question' ? 1 : 2));

  // Live In-App Camera Viewfinder State
  readonly isLiveCameraOpen = signal<boolean>(false);
  readonly isCameraStarting = signal<boolean>(false);
  readonly cameraFacingMode = signal<'environment' | 'user'>('environment');
  private cameraMediaStream: MediaStream | null = null;
  private lastObservedExistingUrl: string | null | undefined = undefined;

  constructor() {
    effect(() => {
      const existing = this.existingImageUrl();
      untracked(() => {
        if (this.lastObservedExistingUrl !== undefined && this.lastObservedExistingUrl !== existing) {
          if (this.items().length > 0) this.clearItems();
        } else if (this.compact() && !existing && this.items().length > 0) {
          this.clearItems();
        }
        this.lastObservedExistingUrl = existing;
      });
    });

    // Teleport Clarity Review modal directly to document.body so parent cards with
    // backdrop-filter / transform / overflow:hidden never clip or trap position:fixed.
    effect(() => {
      const overlayEl = this.clarityModalOverlay()?.nativeElement ?? null;
      if (!isPlatformBrowser(this.platformId)) return;
      if (overlayEl && overlayEl.parentNode !== this.doc.body) {
        this.doc.body.appendChild(overlayEl);
        this.attachedClarityOverlay = overlayEl;
      } else if (!overlayEl) {
        this.attachedClarityOverlay = null;
      }
    });

    // Teleport Live Camera modal directly to document.body for the same reason.
    effect(() => {
      const overlayEl = this.liveCameraOverlay()?.nativeElement ?? null;
      if (!isPlatformBrowser(this.platformId)) return;
      if (overlayEl && overlayEl.parentNode !== this.doc.body) {
        this.doc.body.appendChild(overlayEl);
        this.attachedCameraOverlay = overlayEl;
      } else if (!overlayEl) {
        this.attachedCameraOverlay = null;
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (this.isLiveCameraOpen()) {
      this.closeLiveCamera();
    } else if (this.showClarityModal() && !this.isUploading()) {
      this.cancelClarityModal();
    }
  }

  ngOnDestroy(): void {
    this.closeLiveCamera();
    if (isPlatformBrowser(this.platformId)) {
      if (this.attachedClarityOverlay && this.attachedClarityOverlay.parentNode === this.doc.body) {
        this.doc.body.removeChild(this.attachedClarityOverlay);
      }
      if (this.attachedCameraOverlay && this.attachedCameraOverlay.parentNode === this.doc.body) {
        this.doc.body.removeChild(this.attachedCameraOverlay);
      }
      this.attachedClarityOverlay = null;
      this.attachedCameraOverlay = null;
      revokeBlobPreviewUrls(this.items());
    }
  }

  triggerCamera(fallbackInput?: HTMLInputElement): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const isMobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      ('ontouchstart' in window && window.innerWidth <= 800);

    if (isMobile && fallbackInput) {
      fallbackInput.click();
    } else {
      void this.openLiveCamera(fallbackInput);
    }
  }

  clearItems(): void {
    if (this.items().length === 0 && !this.errorMessage()) return;
    if (isPlatformBrowser(this.platformId)) {
      revokeBlobPreviewUrls(this.items());
    }
    this.items.set([]);
    this.uploadProgress.set(0);
    this.errorMessage.set(null);
  }

  async openLiveCamera(fallbackInput?: HTMLInputElement): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !navigator.mediaDevices?.getUserMedia) {
      fallbackInput?.click();
      return;
    }

    this.errorMessage.set(null);
    this.isLiveCameraOpen.set(true);
    this.isCameraStarting.set(true);

    try {
      await this.initCameraStream();
    } catch (err: any) {
      console.warn('getUserMedia failed, falling back to camera input picker:', err);
      this.closeLiveCamera();
      fallbackInput?.click();
    } finally {
      this.isCameraStarting.set(false);
    }
  }

  async flipCamera(): Promise<void> {
    this.cameraFacingMode.update((m) => (m === 'environment' ? 'user' : 'environment'));
    this.isCameraStarting.set(true);
    try {
      await this.initCameraStream();
    } catch (err) {
      console.warn('Failed to switch camera facing mode:', err);
    } finally {
      this.isCameraStarting.set(false);
    }
  }

  closeLiveCamera(): void {
    if (this.cameraMediaStream) {
      this.cameraMediaStream.getTracks().forEach((track) => track.stop());
      this.cameraMediaStream = null;
    }
    this.isLiveCameraOpen.set(false);
    this.isCameraStarting.set(false);
  }

  capturePhotoFromStream(): void {
    const videoEl = document.getElementById('liveCameraVideo') as HTMLVideoElement | null;
    if (!videoEl || videoEl.videoWidth === 0) {
      this.errorMessage.set('الكاميرا غير جاهزة، انتظر ثانية.');
      return;
    }

    void captureVideoFrameToFile(videoEl).then((file) => {
      if (file) {
        this.closeLiveCamera();
        void this.processFiles([file]);
      } else {
        this.errorMessage.set('تعذر التقاط الصورة، أعد المحاولة.');
      }
    });
  }

  async onFilesSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    if (!inputEl.files || inputEl.files.length === 0) return;
    const files = Array.from(inputEl.files);
    inputEl.value = '';
    await this.processFiles(files);
  }

  async processFiles(files: File[]): Promise<void> {
    this.errorMessage.set(null);
    if (files.length > this.maxFilesAllowed()) {
      this.errorMessage.set(
        this.uploadTarget() === 'question' ? 'مسموح بصورة واحدة فقط.' : 'الحد الأقصى صورتان فقط.'
      );
      return;
    }

    if (files.some((file) => !isAllowedRasterImageFile(file))) {
      this.errorMessage.set('صيغة الملف غير مدعومة. يرجى اختيار صورة صالحة.');
      return;
    }

    this.isProcessing.set(true);
    if (isPlatformBrowser(this.platformId)) {
      revokeBlobPreviewUrls(this.items());
    }

    try {
      const processedItems: CompressedImageItem[] = files.map((file) => {
        const originalSizeKb = calculateImageSizeKb(file.size);
        const previewUrl = isPlatformBrowser(this.platformId) ? URL.createObjectURL(file) : '';
        return {
          id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          originalFile: file,
          compressedBlob: file,
          previewUrl,
          originalSizeKb,
          compressedSizeKb: originalSizeKb,
          rotationDeg: 0,
          uploadStatus: 'PENDING'
        };
      });

      this.items.set(processedItems);

      if (this.uploadTarget() === 'homework') {
        this.activePreviewIndex.set(0);
        this.isClarityConfirmed.set(false);
        this.showClarityModal.set(true);
      } else {
        await this.prepareAndUpload();
      }
    } catch (err: any) {
      console.error('Image processing failed:', err);
      this.errorMessage.set('فشل تجهيز الصورة.');
    } finally {
      this.isProcessing.set(false);
    }
  }

  rotateClockwise(): void {
    const idx = this.activePreviewIndex();
    const current = this.items();
    if (!current[idx]) return;
    current[idx].rotationDeg = (current[idx].rotationDeg + 90) % 360;
    this.items.set([...current]);
  }

  rotateCounterClockwise(): void {
    const idx = this.activePreviewIndex();
    const current = this.items();
    if (!current[idx]) return;
    current[idx].rotationDeg = (current[idx].rotationDeg - 90 + 360) % 360;
    this.items.set([...current]);
  }

  selectPreviewTab(index: number): void {
    this.activePreviewIndex.set(index);
  }

  toggleClarityConfirmation(): void {
    this.isClarityConfirmed.update((v) => !v);
  }

  async confirmAndUpload(): Promise<void> {
    if (!this.isClarityConfirmed()) return;
    this.showClarityModal.set(false);
    await this.prepareAndUpload();
  }

  cancelClarityModal(): void {
    this.showClarityModal.set(false);
    if (isPlatformBrowser(this.platformId)) {
      revokeBlobPreviewUrls(this.items());
    }
    this.items.set([]);
  }

  async executeDirectCdnUpload(): Promise<void> {
    const list = this.items();
    if (list.length === 0) return;

    this.isUploading.set(true);
    this.uploadProgress.set(10);
    this.errorMessage.set(null);

    try {
      const target = this.uploadTarget();
      const sigData = await fetchCloudinaryUploadSignature(
        this.http,
        target,
        this.signatureUrl() ?? undefined
      );
      const maxW = target === 'question' ? 960 : 1280;
      const uploadedUrls: string[] = [];
      const uploadedHomeworkItems: UploadedHomeworkImage[] = [];

      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        item.uploadStatus = 'UPLOADING';
        this.items.set([...list]);

        const optimizedUrl = await uploadBlobWithCloudinarySignature({
          blob: item.compressedBlob,
          filename: this.buildUploadFilename(item.compressedBlob.type),
          signatureData: sigData,
          http: this.http,
          maxWidth: maxW
        });

        const actualSizeKb = calculateImageSizeKb(item.compressedBlob.size);
        item.compressedSizeKb = actualSizeKb;
        item.remoteUrl = optimizedUrl;
        item.uploadStatus = 'SUCCESS';
        uploadedUrls.push(optimizedUrl);
        uploadedHomeworkItems.push({
          url: optimizedUrl,
          sizeKb: actualSizeKb,
          rotationDeg: item.rotationDeg
        });
        this.uploadProgress.set(Math.round(((i + 1) / list.length) * 100));
        this.items.set([...list]);
      }

      if (target === 'question') {
        this.imageUploaded.emit(uploadedUrls[0]);
      } else {
        this.homeworkUploaded.emit(uploadedHomeworkItems);
      }

      if (this.clearOnSuccess()) {
        this.clearItems();
      }
    } catch (err: any) {
      console.error('Direct Cloudinary upload failed:', err);
      this.errorMessage.set('تعذر رفع الصور. تحقق من الاتصال.');
      for (const item of list) {
        if (item.uploadStatus === 'UPLOADING') item.uploadStatus = 'ERROR';
      }
      this.items.set([...list]);
    } finally {
      this.isUploading.set(false);
    }
  }

  removeItem(index: number): void {
    const current = this.items();
    const removed = current[index];
    if (removed && isPlatformBrowser(this.platformId)) {
      revokeBlobPreviewUrls([removed]);
    }
    this.items.set(current.filter((_, idx) => idx !== index));
  }

  private buildUploadFilename(mimeType: string | undefined): string {
    const normalized = (mimeType || '').split(';', 1)[0].trim().toLowerCase();
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/bmp': 'bmp',
      'image/avif': 'avif',
      'image/heic': 'heic',
      'image/heif': 'heif'
    };
    const ext = extMap[normalized] || 'webp';
    return `upload_${Date.now()}.${ext}`;
  }

  private async initCameraStream(): Promise<void> {
    if (this.cameraMediaStream) {
      this.cameraMediaStream.getTracks().forEach((track) => track.stop());
      this.cameraMediaStream = null;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: this.cameraFacingMode() },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    this.cameraMediaStream = stream;

    setTimeout(() => {
      const videoEl = document.getElementById('liveCameraVideo') as HTMLVideoElement | null;
      if (videoEl) {
        videoEl.srcObject = stream;
        videoEl.play().catch((playErr) => console.warn('Camera video play error:', playErr));
      }
    }, 100);
  }

  private async prepareAndUpload(): Promise<void> {
    const list = this.items();
    if (list.length === 0) return;

    if (list.some((item) => !isAllowedRasterImageFile(item.originalFile))) {
      this.errorMessage.set('صيغة الملف غير مدعومة. يرجى اختيار صورة صالحة.');
      return;
    }

    this.isProcessing.set(true);
    const maxDim = this.uploadTarget() === 'question' ? 960 : 1280;
    try {
      for (const item of list) {
        if (isPlatformBrowser(this.platformId)) {
          item.compressedBlob = await compressImageFileToWebP(item.originalFile, {
            maxDimensionPx: maxDim,
            rotationDeg: item.rotationDeg
          });
          item.compressedSizeKb = calculateImageSizeKb(item.compressedBlob.size);
        }
      }
      this.items.set([...list]);
    } catch (err) {
      console.warn('Compression error:', err);
      if (isPlatformBrowser(this.platformId)) {
        revokeBlobPreviewUrls(list);
      }
      this.items.set([]);
      const errMsg = err instanceof Error ? err.message : '';
      const isTooLarge = /150KB|exceeds maximum allowed size/i.test(errMsg);
      const isArabic = this.langService.isArabic();
      this.errorMessage.set(
        isTooLarge
          ? isArabic
            ? 'حجم الصورة كبير جداً، يرجى اختيار صورة أوضح وأصغر حجماً.'
            : 'Image is too large. Please choose a clearer, smaller photo.'
          : isArabic
            ? 'تعذر معالجة الصورة. يرجى اختيار صورة صالحة.'
            : 'Could not process the image. Please choose a valid photo.'
      );
      return;
    } finally {
      this.isProcessing.set(false);
    }

    await this.executeDirectCdnUpload();
  }
}
