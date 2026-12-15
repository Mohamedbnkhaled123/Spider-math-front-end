/**
 * Singleton browser-only PDF.js loader using strictly self-hosted patched pdfjs-dist (>= 4.10.38).
 * Zero external CDN script injections; configures same-origin `GlobalWorkerOptions.workerSrc`
 * consistently and prevents duplicate concurrent loads.
 */

export const LOCAL_PDFJS_MODULE = '/assets/libs/pdfjs/pdf.min.mjs';
export const LOCAL_PDFJS_WORKER = '/assets/libs/pdfjs/pdf.worker.min.mjs';

let pdfJsLoadPromise: Promise<any> | null = null;

function getWindowPdfJs(): any | null {
  if (typeof window === 'undefined') return null;
  return (window as any).pdfjsLib ?? null;
}

function configureWorkerAndCache(lib: any): any {
  if (lib?.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc = LOCAL_PDFJS_WORKER;
  }
  if (typeof window !== 'undefined' && lib && !(window as any).pdfjsLib) {
    (window as any).pdfjsLib = lib;
  }
  return lib;
}

async function importBundledPdfJs(): Promise<any> {
  const mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return (mod as any).default || mod;
}

async function importSelfHostedPdfJsAsset(): Promise<any> {
  if (typeof window === 'undefined') {
    throw new Error('PDF.js cannot be loaded outside a browser environment');
  }
  // Native ESM import of strictly same-origin vendored asset (never an external CDN)
  const assetUrl = new URL(LOCAL_PDFJS_MODULE, window.location.origin).href;
  const mod = await import(/* @vite-ignore */ assetUrl);
  return (mod as any).default || mod;
}

async function resolvePdfJsLib(options: IPdfJsLoadOptions): Promise<any> {
  const existing = getWindowPdfJs();
  if (existing) {
    return configureWorkerAndCache(existing);
  }

  if (options.moduleImporter) {
    const imported = await options.moduleImporter();
    const lib = imported?.default || imported;
    if (!lib?.getDocument) {
      throw new Error('Imported PDF.js module is missing getDocument');
    }
    return configureWorkerAndCache(lib);
  }

  let lastError: unknown = null;

  try {
    const lib = await importBundledPdfJs();
    if (lib?.getDocument) {
      return configureWorkerAndCache(lib);
    }
  } catch (err) {
    lastError = err;
  }

  try {
    const lib = await importSelfHostedPdfJsAsset();
    if (lib?.getDocument) {
      return configureWorkerAndCache(lib);
    }
  } catch (err) {
    lastError = err;
  }

  throw lastError ?? new Error('Failed to load self-hosted PDF.js bundle');
}

export interface IPdfJsLoadOptions {
  readonly preferDynamicImport?: boolean;
  readonly moduleImporter?: () => Promise<any>;
}

/**
 * Returns a memoized Promise resolving to the configured PDF.js library instance.
 * Resets memoization automatically on failure so callers can retry safely.
 */
export function loadPdfJsLib(options: IPdfJsLoadOptions = {}): Promise<any> {
  const existing = getWindowPdfJs();
  if (existing) {
    return Promise.resolve(configureWorkerAndCache(existing));
  }

  if (!pdfJsLoadPromise) {
    pdfJsLoadPromise = resolvePdfJsLib(options).catch((err) => {
      pdfJsLoadPromise = null;
      throw err;
    });
  }
  return pdfJsLoadPromise;
}

/**
 * Resets the internal singleton loader cache (primarily for deterministic unit tests).
 */
export function resetPdfJsLoaderCache(): void {
  pdfJsLoadPromise = null;
}
