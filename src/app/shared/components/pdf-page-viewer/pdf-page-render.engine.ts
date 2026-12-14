export interface PdfPageCacheEntry {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export class PdfPageLruCache {
  private readonly cache = new Map<string, PdfPageCacheEntry>();

  constructor(private readonly maxEntries = 6) {}

  private buildKey(pageNum: number, scale: number): string {
    return `${pageNum}@${scale}`;
  }

  has(pageNum: number, scale: number): boolean {
    return this.cache.has(this.buildKey(pageNum, scale));
  }

  get(pageNum: number, scale: number): PdfPageCacheEntry | undefined {
    const key = this.buildKey(pageNum, scale);
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    // Promote hit entry to most-recently-used position
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry;
  }

  put(pageNum: number, scale: number, entry: PdfPageCacheEntry): void {
    const key = this.buildKey(pageNum, scale);
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    this.cache.set(key, entry);
    if (this.cache.size > this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
  }

  delete(pageNum: number, scale: number): void {
    this.cache.delete(this.buildKey(pageNum, scale));
  }

  clear(): void {
    this.cache.clear();
  }
}

export function readBlobViaFileReader(blob: Blob): Promise<ArrayBuffer> {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read PDF blob'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsArrayBuffer(blob);
  });
}

export function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode PDF page blob as data URL'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader dataUrl error'));
    reader.readAsDataURL(blob);
  });
}

export async function readPdfSourceBytes(
  src: File | Blob | ArrayBuffer | string
): Promise<Uint8Array> {
  let pdfData: Uint8Array | ArrayBuffer;
  if (src instanceof File || src instanceof Blob) {
    if (src.size === 0) {
      throw new Error('Empty PDF file');
    }
    try {
      pdfData =
        typeof src.arrayBuffer === 'function'
          ? await src.arrayBuffer()
          : await readBlobViaFileReader(src);
    } catch {
      pdfData = await readBlobViaFileReader(src);
    }
  } else if (typeof src === 'string') {
    const res = await fetch(src);
    if (!res.ok) {
      throw new Error(`Failed to fetch PDF (HTTP ${res.status})`);
    }
    pdfData = await res.arrayBuffer();
  } else {
    pdfData = src.slice(0);
  }

  return pdfData instanceof ArrayBuffer
    ? new Uint8Array(pdfData.slice(0))
    : new Uint8Array(pdfData);
}

export function drawDataUrlToCanvasElement(
  canvas: HTMLCanvasElement,
  dataUrl: string,
  width: number,
  height: number,
  isStale: () => boolean
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (isStale()) {
        resolve(false);
        return;
      }
      try {
        canvas.setAttribute('dir', 'ltr');
        canvas.style.direction = 'ltr';
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(false);
          return;
        }
        (ctx as CanvasRenderingContext2D).direction = 'ltr';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

export async function encodeCanvasToWebpPayload(
  canvas: HTMLCanvasElement,
  isStale: () => boolean
): Promise<{ blob: Blob; dataUrl: string } | null> {
  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/webp', 0.92);
  });
  if (isStale()) return null;

  let dataUrl: string;
  if (blob.size > 0) {
    try {
      dataUrl = await readBlobAsDataUrl(blob);
    } catch {
      dataUrl = canvas.toDataURL('image/webp', 0.92);
    }
  } else {
    dataUrl = canvas.toDataURL('image/webp', 0.92);
  }
  if (isStale()) return null;

  return { blob, dataUrl };
}

export async function renderPdfPageOffscreen(
  pdfDoc: any,
  pageNum: number,
  scale = 2.0
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string }> {
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.setAttribute('dir', 'ltr');
  canvas.style.direction = 'ltr';
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot acquire canvas 2D context');
  (ctx as CanvasRenderingContext2D).direction = 'ltr';
  await page.render({ canvasContext: ctx, viewport }).promise;
  const dataUrl = canvas.toDataURL('image/webp', 0.92);
  return { canvas, dataUrl };
}
