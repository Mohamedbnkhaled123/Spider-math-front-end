/**
 * Singleton browser-only PDF.js loader with local-first + CDN fallback chain.
 * Configures `GlobalWorkerOptions.workerSrc` consistently and prevents duplicate `<script>` injections.
 */

const LOCAL_PDFJS_SCRIPT = '/assets/libs/pdfjs/pdf.min.js';
const LOCAL_PDFJS_WORKER = '/assets/libs/pdfjs/pdf.worker.min.js';

const CDN_SOURCES: ReadonlyArray<{ readonly script: string; readonly worker: string }> = [
  { script: LOCAL_PDFJS_SCRIPT, worker: LOCAL_PDFJS_WORKER },
  {
    script: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
  },
  {
    script: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
  }
];

let pdfJsLoadPromise: Promise<any> | null = null;

function getWindowPdfJs(): any | null {
  if (typeof window === 'undefined') return null;
  return (window as any).pdfjsLib ?? null;
}

function loadScriptWithWorker(scriptSrc: string, workerSrc: string): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('PDF.js cannot be loaded outside a browser environment'));
      return;
    }

    const script = document.createElement('script');
    script.src = scriptSrc;
    script.async = true;
    script.onload = () => {
      const lib = getWindowPdfJs();
      if (lib) {
        if (lib.GlobalWorkerOptions) {
          lib.GlobalWorkerOptions.workerSrc = workerSrc;
        }
        resolve(lib);
      } else {
        script.remove();
        reject(new Error(`pdfjsLib unavailable after loading ${scriptSrc}`));
      }
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`Failed to load PDF.js script: ${scriptSrc}`));
    };
    document.head.appendChild(script);
  });
}

async function resolvePdfJsLib(preferDynamicImport: boolean): Promise<any> {
  const existing = getWindowPdfJs();
  if (existing) {
    if (existing.GlobalWorkerOptions && !existing.GlobalWorkerOptions.workerSrc) {
      existing.GlobalWorkerOptions.workerSrc = LOCAL_PDFJS_WORKER;
    }
    return existing;
  }

  if (preferDynamicImport) {
    try {
      const pdfjs = await import('pdfjs-dist');
      const lib = (pdfjs as any).default || pdfjs;
      if (lib?.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = LOCAL_PDFJS_WORKER;
      }
      if (typeof window !== 'undefined' && lib && !(window as any).pdfjsLib) {
        (window as any).pdfjsLib = lib;
      }
      return lib;
    } catch {
      // Fall through to script loader chain below
    }
  }

  let lastError: unknown = null;
  for (const source of CDN_SOURCES) {
    try {
      return await loadScriptWithWorker(source.script, source.worker);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('Failed to load PDF.js from all configured sources');
}

export interface IPdfJsLoadOptions {
  readonly preferDynamicImport?: boolean;
}

/**
 * Returns a memoized Promise resolving to the configured PDF.js library instance.
 * Resets memoization automatically on failure so callers can retry safely.
 */
export function loadPdfJsLib(options: IPdfJsLoadOptions = {}): Promise<any> {
  const existing = getWindowPdfJs();
  if (existing) {
    if (existing.GlobalWorkerOptions && !existing.GlobalWorkerOptions.workerSrc) {
      existing.GlobalWorkerOptions.workerSrc = LOCAL_PDFJS_WORKER;
    }
    return Promise.resolve(existing);
  }

  if (!pdfJsLoadPromise) {
    pdfJsLoadPromise = resolvePdfJsLib(Boolean(options.preferDynamicImport)).catch((err) => {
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
