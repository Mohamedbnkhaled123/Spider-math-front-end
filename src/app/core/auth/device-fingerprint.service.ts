import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface IDeviceIdentity {
  readonly deviceUuid: string;
  readonly deviceType: string;
  readonly browserInfo: string;
}

export interface ICryptoRandomProvider {
  randomUUID?: () => string;
  getRandomValues?: <T extends ArrayBufferView>(array: T) => T;
}

const LEGACY_PENDING_PLACEHOLDER = 'SM-PENDING-FINGERPRINT';

/**
 * Generates a cryptographically strong RFC 4122 v4 UUID using `crypto.randomUUID()`
 * with an automatic `crypto.getRandomValues()` fallback (zero `Math.random()`).
 */
export function generateSecureRandomUuid(
  cryptoProvider: ICryptoRandomProvider | undefined =
    typeof globalThis !== 'undefined' ? (globalThis.crypto as ICryptoRandomProvider | undefined) : undefined
): string {
  if (cryptoProvider && typeof cryptoProvider.randomUUID === 'function') {
    return cryptoProvider.randomUUID().toUpperCase();
  }
  if (cryptoProvider && typeof cryptoProvider.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoProvider.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`.toUpperCase();
  }
  throw new Error('Cryptographically secure random number generator is unavailable.');
}

@Injectable({
  providedIn: 'root'
})
export class DeviceFingerprintService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly STORAGE_KEY = 'spider_math_device_uuid';

  private cachedDeviceIdentity: IDeviceIdentity | null = null;
  private ephemeralSessionUuid: string | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.ensureBrowserDeviceUuid();
    }
  }

  /**
   * Generates or retrieves the persistent composite X-Device-UUID.
   * Lazily loads @fingerprintjs/fingerprintjs only when explicitly requested (e.g. login/device approval)
   * to keep the public landing page completely free of CPU overhead.
   */
  async getOrCreateDeviceIdentity(): Promise<IDeviceIdentity> {
    if (this.cachedDeviceIdentity) {
      return this.cachedDeviceIdentity;
    }

    if (!isPlatformBrowser(this.platformId)) {
      // SSR Fallback
      return {
        deviceUuid: 'SSR_STATIC_DEVICE_NODE',
        deviceType: 'Server-Side Rendering Environment',
        browserInfo: 'Angular SSR / Node.js'
      };
    }

    // 1. Check LocalStorage for existing verified UUID
    let storedUuid = this.readStoredUuid();

    if (!storedUuid || storedUuid.startsWith('SM-INIT-')) {
      try {
        const FingerprintJS = (await import('@fingerprintjs/fingerprintjs')).default;
        const fp = await FingerprintJS.load();
        const result = await fp.get();
        // Create composite UUID combining visitorId and CSPRNG entropy
        const entropySeed = generateSecureRandomUuid().replace(/-/g, '').slice(0, 16);
        storedUuid = `SM-${result.visitorId}-${entropySeed}`.toUpperCase();
        this.persistUuid(storedUuid);
      } catch (err) {
        console.warn('[DeviceFingerprintService] Fingerprint generation fallback:', err);
        storedUuid = storedUuid || `SM-FALLBACK-${generateSecureRandomUuid()}`;
        this.persistUuid(storedUuid);
      }
    }

    const deviceType = this.resolveDeviceType();
    const browserInfo = this.resolveBrowserInfo();

    this.cachedDeviceIdentity = {
      deviceUuid: storedUuid,
      deviceType,
      browserInfo
    };

    return this.cachedDeviceIdentity;
  }

  /**
   * Synchronously reads or lazily mints a CSPRNG device UUID for browser sessions.
   * Never returns the static legacy placeholder `'SM-PENDING-FINGERPRINT'`.
   */
  getExistingDeviceUuidSync(): string {
    if (!isPlatformBrowser(this.platformId)) {
      return 'SSR_STATIC_DEVICE_NODE';
    }
    return this.ensureBrowserDeviceUuid();
  }

  private ensureBrowserDeviceUuid(): string {
    try {
      const existing = localStorage.getItem(this.STORAGE_KEY)?.trim() || '';
      if (existing && existing !== LEGACY_PENDING_PLACEHOLDER) {
        this.ephemeralSessionUuid = existing;
        return existing;
      }
      const minted =
        this.ephemeralSessionUuid && this.ephemeralSessionUuid !== LEGACY_PENDING_PLACEHOLDER
          ? this.ephemeralSessionUuid
          : `SM-INIT-${generateSecureRandomUuid()}`;
      this.ephemeralSessionUuid = minted;
      try {
        localStorage.setItem(this.STORAGE_KEY, minted);
      } catch {
        // Storage quota/privacy restriction; keep stable ephemeral CSPRNG UUID in memory
      }
      return minted;
    } catch {
      if (!this.ephemeralSessionUuid) {
        this.ephemeralSessionUuid = `SM-INIT-${generateSecureRandomUuid()}`;
      }
      return this.ephemeralSessionUuid;
    }
  }

  private readStoredUuid(): string | null {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY)?.trim() || '';
      if (!raw || raw === LEGACY_PENDING_PLACEHOLDER) return null;
      return raw;
    } catch {
      return this.ephemeralSessionUuid;
    }
  }

  private persistUuid(uuid: string): void {
    this.ephemeralSessionUuid = uuid;
    try {
      localStorage.setItem(this.STORAGE_KEY, uuid);
    } catch {
      // Ignore storage write errors in restricted privacy contexts
    }
  }

  private resolveDeviceType(): string {
    const ua = navigator.userAgent;
    if (/tablet|ipad/i.test(ua)) return 'Tablet Device';
    if (/mobile|android|iphone/i.test(ua)) return 'Mobile Smartphone';
    if (/macintosh|mac os x/i.test(ua)) return 'Desktop - macOS';
    if (/windows/i.test(ua)) return 'Desktop - Windows';
    if (/linux/i.test(ua)) return 'Desktop - Linux';
    return 'Desktop Browser';
  }

  private resolveBrowserInfo(): string {
    const ua = navigator.userAgent;
    let browser = 'Unknown Browser';
    if (ua.includes('Firefox/')) browser = `Firefox ${ua.split('Firefox/')[1]?.split(' ')[0] ?? ''}`;
    else if (ua.includes('Edg/')) browser = `Edge ${ua.split('Edg/')[1]?.split(' ')[0] ?? ''}`;
    else if (ua.includes('Chrome/')) browser = `Chrome ${ua.split('Chrome/')[1]?.split(' ')[0] ?? ''}`;
    else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Safari';
    return browser.trim();
  }
}
