import { signal } from '@angular/core';

export interface IDragPoint {
  readonly x: number;
  readonly y: number;
}

interface IDragRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Reusable floating panel drag controller with pointer capture, viewport bounds clamping,
 * sticky navbar clearance, and automatic bottom-docking on narrow mobile screens (< 640px).
 */
export class FloatingDragController {
  readonly dragPosition = signal<IDragPoint | null>(null);
  readonly isDragging = signal<boolean>(false);

  private dragStartPointer: IDragPoint | null = null;
  private dragStartRect: IDragRect | null = null;
  private activeHandleEl: HTMLElement | null = null;

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    if (this.isDragging()) {
      this.onDragMove(e);
    }
  };

  private readonly onWindowPointerUp = (e: PointerEvent): void => {
    if (this.isDragging()) {
      this.onDragEnd(e);
    }
  };

  start(event: PointerEvent, containerEl: HTMLElement | null | undefined): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    const targetEl = event.target as HTMLElement | null;
    if (
      targetEl &&
      (targetEl.closest('button') || targetEl.closest('input') || targetEl.closest('select'))
    ) {
      return;
    }

    if (!containerEl) return;

    const rect = containerEl.getBoundingClientRect();
    this.dragStartPointer = { x: event.clientX, y: event.clientY };
    this.dragStartRect = {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height
    };
    this.isDragging.set(true);

    const handleEl = event.currentTarget as HTMLElement | null;
    this.activeHandleEl = handleEl;
    try {
      handleEl?.setPointerCapture(event.pointerId);
    } catch {}

    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.onWindowPointerMove);
      window.addEventListener('pointerup', this.onWindowPointerUp);
      window.addEventListener('pointercancel', this.onWindowPointerUp);
    }

    event.preventDefault();
  }

  onDragMove(event: PointerEvent): void {
    if (
      !this.isDragging() ||
      !this.dragStartPointer ||
      !this.dragStartRect ||
      typeof window === 'undefined'
    ) {
      return;
    }

    const rawX = this.dragStartRect.x + (event.clientX - this.dragStartPointer.x);
    const rawY = this.dragStartRect.y + (event.clientY - this.dragStartPointer.y);

    const clamped = this.clampToViewport(
      rawX,
      rawY,
      this.dragStartRect.width,
      this.dragStartRect.height
    );
    this.dragPosition.set(clamped);
  }

  onDragEnd(event: PointerEvent): void {
    if (!this.isDragging()) return;

    const handleEl = this.activeHandleEl ?? (event.currentTarget as HTMLElement | null);
    try {
      if (handleEl?.hasPointerCapture && handleEl.hasPointerCapture(event.pointerId)) {
        handleEl.releasePointerCapture(event.pointerId);
      }
    } catch {}

    this.detachWindowListeners();
    this.isDragging.set(false);
    this.dragStartPointer = null;
    this.dragStartRect = null;
    this.activeHandleEl = null;
  }

  reclampOnResize(containerEl: HTMLElement | null | undefined): void {
    if (typeof window === 'undefined') return;

    const viewportWidth = Math.min(
      window.innerWidth,
      document.documentElement.clientWidth || window.innerWidth
    );

    if (viewportWidth < 640) {
      if (this.dragPosition() !== null) {
        this.dragPosition.set(null);
      }
      return;
    }

    const pos = this.dragPosition();
    if (!pos || !containerEl) return;

    const rect = containerEl.getBoundingClientRect();
    const clamped = this.clampToViewport(pos.x, pos.y, rect.width, rect.height);
    if (clamped.x !== pos.x || clamped.y !== pos.y) {
      this.dragPosition.set(clamped);
    }
  }

  reset(): void {
    this.dragPosition.set(null);
  }

  destroy(): void {
    this.detachWindowListeners();
    this.isDragging.set(false);
    this.dragStartPointer = null;
    this.dragStartRect = null;
    this.activeHandleEl = null;
  }

  private detachWindowListeners(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.onWindowPointerMove);
      window.removeEventListener('pointerup', this.onWindowPointerUp);
      window.removeEventListener('pointercancel', this.onWindowPointerUp);
    }
  }

  private clampToViewport(x: number, y: number, width: number, height: number): IDragPoint {
    const padding = 8;
    const viewportWidth = Math.min(
      window.innerWidth,
      document.documentElement.clientWidth || window.innerWidth
    );
    const viewportHeight = Math.min(
      window.innerHeight,
      document.documentElement.clientHeight || window.innerHeight
    );
    const headerClearance = viewportWidth < 640 ? 64 : 80;
    const minY = headerClearance + padding;
    const maxX = Math.max(padding, viewportWidth - width - padding);
    const maxY = Math.max(minY, viewportHeight - height - padding);

    return {
      x: Math.min(Math.max(padding, x), maxX),
      y: Math.min(Math.max(minY, y), maxY)
    };
  }
}
