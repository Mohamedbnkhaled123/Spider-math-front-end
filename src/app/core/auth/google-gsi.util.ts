export const SPIDER_GOOGLE_CLIENT_ID =
  '157492277386-n7dudqv4devn897v381bpvf8b101bi8s.apps.googleusercontent.com';

let gsiLoadPromise: Promise<boolean> | null = null;

/**
 * Ensures the Google Identity Services (GIS) client script is loaded in browser context
 * using native load/error events instead of Zone-thrashing polling intervals.
 */
export function ensureGoogleGsiScriptLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }

  const win = window as any;
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve(true);
  }

  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    let script = document.querySelector(
      'script[src*="accounts.google.com/gsi/client"]'
    ) as HTMLScriptElement | null;

    const cleanup = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (script) {
        script.removeEventListener('load', onLoad);
        script.removeEventListener('error', onError);
      }
    };

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!ok) {
        gsiLoadPromise = null;
      }
      resolve(ok);
    };

    const onLoad = () => finish(Boolean(win.google?.accounts?.oauth2));
    const onError = () => finish(false);

    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
    }

    timeoutId = setTimeout(() => {
      finish(Boolean(win.google?.accounts?.oauth2));
    }, 6000);
  });

  return gsiLoadPromise;
}
