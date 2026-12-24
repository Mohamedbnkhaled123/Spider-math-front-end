import { loadPdfJsLib } from '../../../../../core/utils/pdfjs-loader.util';
import {
  readPdfSourceBytes,
  renderPdfPageOffscreen
} from '../../../../../shared/components/pdf-page-viewer/pdf-page-render.engine';
import type { AiExtractionFileCloudService } from './ai-extraction-file-cloud.service';

export const MAX_ANSWER_KEY_PDF_BYTES = 2.5 * 1024 * 1024;
export const MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN = 4_000_000;

export type AnswerKeyReadResult =
  | {
      kind: 'pdf';
      file: File;
      fileName: string;
      dataUrl: string;
    }
  | {
      kind: 'image';
      fileName: string;
      dataUrl: string;
    }
  | {
      kind: 'error';
      message: string;
    };

export function detectImageMimeFromDataUrl(
  dataUrl: string | null | undefined
): 'image/webp' | 'image/jpeg' | 'image/png' {
  const match = /^data:(image\/(?:webp|jpeg|png));base64,/i.exec(dataUrl || '');
  return match ? (match[1].toLowerCase() as 'image/webp' | 'image/jpeg' | 'image/png') : 'image/webp';
}

export function computeSourceFileFingerprint(file: File | null | undefined): string | null {
  if (!file) return null;
  return `${file.size}:${file.lastModified}`;
}

export function compressCanvasImageForAnswerKey(
  canvas: HTMLCanvasElement | null,
  fallbackDataUrl: string | null,
  optimizeFn: (
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim?: number,
    quality?: number
  ) => string
): string {
  let optimized = optimizeFn(canvas, fallbackDataUrl, 1800, 0.85);
  if (optimized.length > MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN) {
    optimized = optimizeFn(canvas, fallbackDataUrl, 1400, 0.72);
  }
  if (optimized.length > MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN && canvas && canvas.width > 0 && canvas.height > 0) {
    try {
      const reencodedWebp = canvas.toDataURL('image/webp', 0.72);
      if (reencodedWebp && reencodedWebp.length > 30 && reencodedWebp.length < optimized.length) {
        optimized = reencodedWebp;
      }
      if (optimized.length > MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN) {
        const reencodedJpeg = canvas.toDataURL('image/jpeg', 0.72);
        if (reencodedJpeg && reencodedJpeg.length > 30 && reencodedJpeg.length < optimized.length) {
          optimized = reencodedJpeg;
        }
      }
    } catch {
      // ignore fallback canvas encoding errors
    }
  }
  return optimized;
}

export function buildAnswerKeyPdfTooLargeError(isAr: boolean): string {
  return isAr
    ? 'حجم ملف PDF لنموذج الإجابة يتجاوز الحد المسموح (2.5 ميجابايت). يرجى ضغط الملف أو إرفاق صورة لصفحة الإجابة.'
    : 'Answer key PDF exceeds the 2.5 MB limit. Please compress it or attach an image of the answer page.';
}

export async function readAndValidateAnswerKeyFile(params: {
  rawFile: File;
  isArabic: boolean;
  fileCloud: AiExtractionFileCloudService;
  optimizeFn: (
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim?: number,
    quality?: number
  ) => string;
}): Promise<AnswerKeyReadResult> {
  const { rawFile, isArabic: isAr, fileCloud, optimizeFn } = params;
  const rawMime = (rawFile.type || '').toLowerCase();
  const rawName = (rawFile.name || '').toLowerCase();
  const looksLikePdf = rawMime === 'application/pdf' || rawName.endsWith('.pdf');
  if (looksLikePdf && rawFile.size > MAX_ANSWER_KEY_PDF_BYTES) {
    return { kind: 'error', message: buildAnswerKeyPdfTooLargeError(isAr) };
  }

  const [file] = await fileCloud.materializeUserFiles([rawFile]);
  const mime = (file.type || '').toLowerCase();
  const lowerName = (file.name || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(lowerName);

  if (isPdf) {
    if (file.size > MAX_ANSWER_KEY_PDF_BYTES) {
      return { kind: 'error', message: buildAnswerKeyPdfTooLargeError(isAr) };
    }
    const dataUrl = await fileCloud.readBlobAsDataUrl(file);
    if (!dataUrl || dataUrl.length < 20) {
      throw new Error('EMPTY_ANSWER_KEY_PDF');
    }
    return { kind: 'pdf', file, fileName: file.name, dataUrl };
  }

  if (isImage) {
    const rendered = await fileCloud.loadImageFileToCanvas(file);
    const optimized = compressCanvasImageForAnswerKey(rendered.canvas, rendered.dataUrl, optimizeFn);
    if (!optimized || optimized.length < 20) {
      throw new Error('INVALID_ANSWER_KEY_IMAGE');
    }
    return { kind: 'image', fileName: file.name, dataUrl: optimized };
  }

  return {
    kind: 'error',
    message: isAr
      ? 'يرجى اختيار ملف PDF أو صورة صالحة لنموذج الإجابة.'
      : 'Please choose a valid PDF file or image for the answer key.'
  };
}

/**
 * Best-effort PDF page count inspection using self-hosted PDF.js.
 * Returns 0 on failure so malformed/synthetic test PDFs never block attachment.
 */
export async function detectAnswerKeyPdfPageCount(file: File): Promise<number> {
  let pdfDoc: { numPages?: number; destroy?: () => void } | null = null;
  try {
    const pdfjsLib = await loadPdfJsLib({ preferDynamicImport: true });
    const bytes = await readPdfSourceBytes(file);
    const loadingTask = pdfjsLib.getDocument({ data: bytes, isEvalSupported: false });
    pdfDoc = await loadingTask.promise;
    const count = Number(pdfDoc?.numPages || 0);
    return Number.isInteger(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  } finally {
    try {
      pdfDoc?.destroy?.();
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * Renders a single page of an attached Answer Key PDF into a compressed WebP data URL.
 */
export async function renderAnswerKeyPdfPageToDataUrl(
  file: File,
  pageNumber: number,
  optimizeFn: (
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim?: number,
    quality?: number
  ) => string
): Promise<string> {
  let pdfDoc: {
    numPages?: number;
    getPage?: (n: number) => Promise<unknown>;
    destroy?: () => void;
  } | null = null;
  let renderedCanvas: HTMLCanvasElement | null = null;
  try {
    const pdfjsLib = await loadPdfJsLib({ preferDynamicImport: true });
    const bytes = await readPdfSourceBytes(file);
    const loadingTask = pdfjsLib.getDocument({ data: bytes, isEvalSupported: false });
    pdfDoc = await loadingTask.promise;
    const total = Math.max(1, Number(pdfDoc?.numPages || 1));
    const safePage = Math.max(1, Math.min(total, Math.round(pageNumber)));
    const rendered = await renderPdfPageOffscreen(pdfDoc, safePage, 2.0);
    renderedCanvas = rendered.canvas;

    const optimized = compressCanvasImageForAnswerKey(rendered.canvas, rendered.dataUrl, optimizeFn);
    if (!optimized || optimized.length < 20) {
      throw new Error('EMPTY_RENDERED_ANSWER_KEY_PAGE');
    }
    return optimized;
  } finally {
    if (renderedCanvas) {
      renderedCanvas.width = 0;
      renderedCanvas.height = 0;
    }
    try {
      pdfDoc?.destroy?.();
    } catch {
      // ignore cleanup errors
    }
  }
}
