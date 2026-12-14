import { isPlatformBrowser } from '@angular/common';

interface ScrollLockState {
  count: number;
  previousOverflow: string;
}

const documentScrollLocks = new WeakMap<Document, ScrollLockState>();

/**
 * Attaches fixed-position overlay elements directly to `document.body` so ancestors using
 * `contain: layout`, `content-visibility: auto`, `transform`, or `backdrop-filter` never trap
 * `position: fixed` or clip modal footers, while coordinating reference-counted body scroll locks.
 */
export class BodyPortalHost {
  private readonly attached = new Set<HTMLElement>();
  private isLocked = false;

  /**
   * Appends currently rendered elements to `doc.body`, prunes detached nodes, and updates
   * this host's scroll-lock contribution on `doc.body`.
   */
  sync(
    doc: Document,
    platformId: object,
    elements: ReadonlyArray<HTMLElement | null | undefined>,
    shouldLockScroll: boolean = false
  ): void {
    if (!isPlatformBrowser(platformId) || !doc?.body) return;

    const activeSet = new Set<HTMLElement>();
    for (const el of elements) {
      if (!el) continue;
      activeSet.add(el);
      if (el.parentNode !== doc.body) {
        doc.body.appendChild(el);
      }
      this.attached.add(el);
    }

    for (const prev of Array.from(this.attached)) {
      if (!activeSet.has(prev)) {
        if (prev.parentNode === doc.body) {
          doc.body.removeChild(prev);
        }
        this.attached.delete(prev);
      }
    }

    this.setScrollLocked(doc, platformId, shouldLockScroll);
  }

  /**
   * Releases this host's scroll-lock contribution and removes all portaled elements from `doc.body`.
   */
  destroy(doc: Document, platformId: object): void {
    this.setScrollLocked(doc, platformId, false);
    if (!isPlatformBrowser(platformId) || !doc?.body) return;

    for (const el of this.attached) {
      if (el.parentNode === doc.body) {
        doc.body.removeChild(el);
      }
    }
    this.attached.clear();
  }

  private setScrollLocked(doc: Document, platformId: object, locked: boolean): void {
    if (!isPlatformBrowser(platformId) || !doc?.body || this.isLocked === locked) return;

    if (locked) {
      const current = documentScrollLocks.get(doc) ?? {
        count: 0,
        previousOverflow: doc.body.style.overflow
      };
      if (current.count === 0) {
        current.previousOverflow = doc.body.style.overflow;
        doc.body.style.overflow = 'hidden';
      }
      current.count += 1;
      documentScrollLocks.set(doc, current);
      this.isLocked = true;
      return;
    }

    const current = documentScrollLocks.get(doc);
    if (current) {
      current.count = Math.max(0, current.count - 1);
      if (current.count === 0) {
        doc.body.style.overflow = current.previousOverflow;
        documentScrollLocks.delete(doc);
      }
    }
    this.isLocked = false;
  }
}
