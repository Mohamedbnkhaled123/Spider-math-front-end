import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID } from '@angular/core';

export type EscapeKeyHandler = (event: KeyboardEvent) => boolean | void;

interface IEscapeDocRegistry {
  handlers: EscapeKeyHandler[];
  listener: (event: KeyboardEvent) => void;
}

const documentRegistries = new WeakMap<Document, IEscapeDocRegistry>();

function ensureDocumentRegistry(doc: Document): IEscapeDocRegistry {
  let registry = documentRegistries.get(doc);
  if (!registry) {
    const handlers: EscapeKeyHandler[] = [];
    const listener = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      // Dispatch LIFO (topmost / most recently mounted overlay first).
      // If a handler returns `true`, it consumed the Escape press so underlying modals stay open.
      for (let i = handlers.length - 1; i >= 0; i--) {
        const consumed = handlers[i](event);
        if (consumed === true) {
          break;
        }
      }
    };
    registry = { handlers, listener };
    documentRegistries.set(doc, registry);
    doc.addEventListener('keydown', listener);
  }
  return registry;
}

/**
 * Registers a document-level `Escape` keydown handler within an Angular injection context
 * using LIFO priority (topmost mounted dialog/lightbox first) and cleans it up automatically on destroy.
 * Return `true` from `onEscape` when an active overlay was closed to prevent underlying modals from closing too.
 */
export function registerEscapeKeyHandler(onEscape: EscapeKeyHandler): void {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) return;

  const doc = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  const registry = ensureDocumentRegistry(doc);

  registry.handlers.push(onEscape);
  destroyRef.onDestroy(() => {
    const idx = registry.handlers.lastIndexOf(onEscape);
    if (idx !== -1) {
      registry.handlers.splice(idx, 1);
    }
    if (registry.handlers.length === 0) {
      doc.removeEventListener('keydown', registry.listener);
      documentRegistries.delete(doc);
    }
  });
}
