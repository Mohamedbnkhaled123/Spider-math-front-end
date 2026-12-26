import { HttpClient } from '@angular/common/http';
import { ICachedFileSession } from '@core/models';
import { loadPdfJsLib } from '../../core/utils/pdfjs-loader.util';
import {
  readPdfSourceBytes,
  renderPdfPageOffscreen
} from '../components/pdf-page-viewer/pdf-page-render.engine';
import {
  downloadRemotePdfFile,
  loadRemoteImageToCanvas
} from './extraction-source-storage.util';

export interface IResolvedExtractionPage {
  source: HTMLCanvasElement | string;
  pageNumber: number;
  totalPages: number;
  downloadedPdfFile?: File;
}

interface IPdfDocumentLike {
  numPages: number;
  getPage(pageNum: number): Promise<unknown>;
  destroy?: () => void;
}

interface IPdfJsLibLike {
  getDocument(params: { data: Uint8Array; isEvalSupported: boolean }): {
    promise: Promise<IPdfDocumentLike>;
  };
}

const MAX_CACHED_PAGES = 10;
const renderedPageCache = new Map<string, HTMLCanvasElement>();

let cachedPdfKey: string | null = null;
let cachedPdfDoc: IPdfDocumentLike | null = null;

function buildSourceKey(session: ICachedFileSession): string {
  const filePart =
    session.file instanceof File
      ? `${session.file.name}:${session.file.size}:${session.file.lastModified}`
      : session.file instanceof Blob
        ? `blob:${session.file.size}:${session.file.type}`
        : '';
  const remotePart = session.remoteFileUrl || session.remoteFileUrls?.[0] || '';
  return `${session.fileType}|${remotePart}|${filePart}|${session.fileName || ''}`;
}

function putCachedPage(cacheKey: string, canvas: HTMLCanvasElement): void {
  if (renderedPageCache.has(cacheKey)) {
    renderedPageCache.delete(cacheKey);
  }
  renderedPageCache.set(cacheKey, canvas);
  if (renderedPageCache.size > MAX_CACHED_PAGES) {
    const oldest = renderedPageCache.keys().next().value;
    if (oldest !== undefined) {
      renderedPageCache.delete(oldest);
    }
  }
}

export function clearExtractionPageRendererCache(): void {
  renderedPageCache.clear();
  if (cachedPdfDoc) {
    try {
      cachedPdfDoc.destroy?.();
    } catch {
      // Ignore pdfjs cleanup errors
    }
    cachedPdfDoc = null;
  }
  cachedPdfKey = null;
}

export function resolveSessionTotalPages(session: ICachedFileSession | null | undefined): number {
  if (!session) return 1;
  if (session.fileType === 'image') {
    return Math.max(
      1,
      session.totalPages || 0,
      session.uploadedImages?.length || 0,
      session.remoteFileUrls?.length || 0
    );
  }
  return Math.max(1, session.totalPages || 1);
}

/**
 * Synchronously resolves an image source ONLY when it is guaranteed to belong to `pageNumber`.
 * Returns null if rendering or remote fetching is required (never returns a wrong page).
 */
export function resolveSessionPageSync(
  session: ICachedFileSession | null | undefined,
  pageNumber: number
): HTMLCanvasElement | string | null {
  if (!session) return null;
  const target = Math.max(1, Math.floor(pageNumber || 1));
  const sourceKey = buildSourceKey(session);
  const cached = renderedPageCache.get(`${sourceKey}#${target}`);
  if (cached && cached.width > 0 && cached.height > 0) {
    return cached;
  }

  if (session.fileType === 'image') {
    const localEntry = session.uploadedImages?.[target - 1];
    if (localEntry?.dataUrl) {
      return localEntry.dataUrl;
    }
    if (session.pageNumber === target) {
      if (session.canvas && session.canvas.width > 0 && session.canvas.height > 0) {
        return session.canvas;
      }
      if (session.dataUrl) {
        return session.dataUrl;
      }
    }
    const remoteUrl =
      session.remoteFileUrls?.[target - 1] || (target === 1 ? session.remoteFileUrl : null);
    if (remoteUrl) {
      return remoteUrl;
    }
    return null;
  }

  // PDF: only reuse session.canvas / session.dataUrl when session.pageNumber matches target
  if (session.pageNumber === target) {
    if (session.canvas && session.canvas.width > 0 && session.canvas.height > 0) {
      return session.canvas;
    }
    if (session.dataUrl) {
      return session.dataUrl;
    }
  }
  return null;
}

/**
 * Resolves the exact requested `pageNumber` for a PDF or multi-image extraction session.
 * - Multi-image: loads local dataUrl or CORS-safe remote image canvas for `pageNumber - 1`.
 * - PDF: reuses local File/Blob or downloads remote Cloudinary PDF, renders `pageNumber` offscreen via pdfjs,
 *   and caches the canvas for instant subsequent page flips.
 */
export async function resolveExtractionSessionPageImage(params: {
  session: ICachedFileSession;
  pageNumber: number;
  http: HttpClient;
  scale?: number;
}): Promise<IResolvedExtractionPage> {
  const { session, http } = params;
  const totalPagesEstimate = resolveSessionTotalPages(session);
  const requestedPage = Math.max(1, Math.min(totalPagesEstimate, Math.floor(params.pageNumber || 1)));
  const sourceKey = buildSourceKey(session);
  const pageCacheKey = `${sourceKey}#${requestedPage}`;

  const cached = renderedPageCache.get(pageCacheKey);
  if (cached && cached.width > 0 && cached.height > 0) {
    return {
      source: cached,
      pageNumber: requestedPage,
      totalPages: totalPagesEstimate
    };
  }

  if (session.fileType === 'image') {
    const localEntry = session.uploadedImages?.[requestedPage - 1];
    if (localEntry?.dataUrl) {
      return {
        source: localEntry.dataUrl,
        pageNumber: requestedPage,
        totalPages: totalPagesEstimate
      };
    }

    const remoteUrl =
      session.remoteFileUrls?.[requestedPage - 1] ||
      (requestedPage === 1 ? session.remoteFileUrl : null);
    if (remoteUrl) {
      const fileName =
        session.remoteFileNames?.[requestedPage - 1] ||
        session.fileName ||
        `page_${requestedPage}.webp`;
      const loaded = await loadRemoteImageToCanvas(remoteUrl, fileName);
      putCachedPage(pageCacheKey, loaded.canvas);
      return {
        source: loaded.canvas,
        pageNumber: requestedPage,
        totalPages: totalPagesEstimate
      };
    }

    if (session.pageNumber === requestedPage && (session.canvas || session.dataUrl)) {
      return {
        source: (session.canvas || session.dataUrl) as HTMLCanvasElement | string,
        pageNumber: requestedPage,
        totalPages: totalPagesEstimate
      };
    }

    throw new Error('EXTRACTION_IMAGE_PAGE_UNAVAILABLE');
  }

  // PDF path
  let pdfFile: File | Blob | null = session.file || null;
  let downloadedPdfFile: File | undefined;

  if (!pdfFile && session.remoteFileUrl) {
    downloadedPdfFile = await downloadRemotePdfFile(
      session.remoteFileUrl,
      session.fileName || 'document.pdf',
      session.remotePublicId,
      http
    );
    pdfFile = downloadedPdfFile;
  }

  if (!pdfFile) {
    if (session.pageNumber === requestedPage && (session.canvas || session.dataUrl)) {
      return {
        source: (session.canvas || session.dataUrl) as HTMLCanvasElement | string,
        pageNumber: requestedPage,
        totalPages: totalPagesEstimate
      };
    }
    throw new Error('EXTRACTION_PDF_SOURCE_UNAVAILABLE');
  }

  const effectiveSourceKey = downloadedPdfFile
    ? buildSourceKey({ ...session, file: downloadedPdfFile })
    : sourceKey;

  let pdfDoc = cachedPdfKey === effectiveSourceKey ? cachedPdfDoc : null;
  if (!pdfDoc) {
    const pdfjsLib = (await loadPdfJsLib({ preferDynamicImport: true })) as IPdfJsLibLike;
    const safeBytes = await readPdfSourceBytes(pdfFile);
    const loadedDoc = await pdfjsLib.getDocument({ data: safeBytes, isEvalSupported: false }).promise;
    if (cachedPdfDoc && cachedPdfDoc !== loadedDoc) {
      try {
        cachedPdfDoc.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
    }
    cachedPdfDoc = loadedDoc;
    cachedPdfKey = effectiveSourceKey;
    pdfDoc = loadedDoc;
  }

  const actualTotalPages = Math.max(1, Number(pdfDoc.numPages) || totalPagesEstimate);
  const clampedPage = Math.max(1, Math.min(actualTotalPages, Math.floor(params.pageNumber || 1)));
  const rendered = await renderPdfPageOffscreen(pdfDoc, clampedPage, params.scale ?? 2.0);
  putCachedPage(`${effectiveSourceKey}#${clampedPage}`, rendered.canvas);
  putCachedPage(`${sourceKey}#${clampedPage}`, rendered.canvas);

  return {
    source: rendered.canvas,
    pageNumber: clampedPage,
    totalPages: actualTotalPages,
    ...(downloadedPdfFile ? { downloadedPdfFile } : {})
  };
}
