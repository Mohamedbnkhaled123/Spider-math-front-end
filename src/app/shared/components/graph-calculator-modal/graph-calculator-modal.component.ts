import {
  Component,
  ChangeDetectionStrategy,
  input,
  model,
  output,
  signal,
  computed,
  inject,
  PLATFORM_ID,
  HostListener,
  viewChild,
  effect,
  ElementRef,
  OnInit,
  OnDestroy
} from '@angular/core';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CalculatorModalFactory } from './calculator-modal.factory';
import {
  CalculatorCoordinates,
  CalculatorPreset,
  CalculatorType
} from './graph-calculator-modal.models';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 12: Graph Calculator Modal Component (Full Desmos API Engine)
 * 
 * - Embeds official Desmos Graphing Calculator API with full interactivity:
 *   * Left expressions panel (+ menu, functions, sliders, tables, f(x))
 *   * Bottom on-screen math keypad (sin, cos, tan, log, roots, variables, digits)
 *   * Graph settings menu (radians/degrees, grid toggle, axis bounds)
 *   * Interactive zoom & trace tools
 * - Strictly obeys 'NONE' | 'DESMOS' contract (GeoGebra completely excluded)
 */
@Component({
  selector: 'app-graph-calculator-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './graph-calculator-modal.component.html',
  styleUrl: './graph-calculator-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GraphCalculatorModalComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  readonly langService = inject(LangService);

  // Inputs & Outputs
  readonly isOpen = model<boolean>(false);
  readonly calculatorType = input<CalculatorType>('DESMOS');
  readonly initialExpression = input<string>('');
  readonly closed = output<void>();

  // State Signals
  readonly isDocked = signal<boolean>(true);
  readonly showPresets = signal<boolean>(false);
  readonly splitWidthVw = signal<number>(48);
  readonly splitHeightDvh = signal<number>(46);
  readonly isResizingSplit = signal<boolean>(false);
  readonly isCollapsed = signal<boolean>(false);
  readonly isMaximized = signal<boolean>(false);
  readonly position = signal<CalculatorCoordinates>({ x: 20, y: 70 });
  readonly isDragging = signal<boolean>(false);
  readonly isEngineLoading = signal<boolean>(false);
  readonly copiedNotification = signal<string | null>(null);

  readonly isSplitActive = computed<boolean>(
    () =>
      this.isOpen() &&
      this.config().isSupported &&
      this.isDocked() &&
      !this.isMaximized() &&
      !this.isCollapsed()
  );

  // Dragging mechanics
  private dragStartX = 0;
  private dragStartY = 0;
  private initialPosX = 0;
  private initialPosY = 0;

  // Desmos Sandbox Frame Bridge (isolated opaque-origin MessageChannel + per-session nonce)
  private desmosFrameElement: HTMLIFrameElement | null = null;
  private desmosPort: MessagePort | null = null;
  private sessionNonce: string | null = null;
  private handshakeInitiatedForFrame: HTMLIFrameElement | null = null;
  private isDesmosReady = false;
  private frameReadyFallbackTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly desmosFrameRef = viewChild<ElementRef<HTMLIFrameElement>>('desmosFrame');

  constructor() {
    effect(() => {
      this.syncDesmosFrameElement(this.desmosFrameRef()?.nativeElement ?? null);
    });
    effect(() => {
      this.syncDocumentSplitState(
        this.isSplitActive(),
        this.isResizingSplit(),
        this.splitWidthVw(),
        this.splitHeightDvh()
      );
    });
  }

  private syncDocumentSplitState(
    active: boolean,
    resizing: boolean,
    widthVw: number,
    heightDvh: number
  ): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.document.documentElement;
    if (active) {
      root.classList.add('sm-desmos-split-active');
      root.style.setProperty('--sm-desmos-split-width', `${widthVw}vw`);
      root.style.setProperty('--sm-desmos-split-height', `${heightDvh}dvh`);
    } else {
      root.classList.remove('sm-desmos-split-active');
      root.style.removeProperty('--sm-desmos-split-width');
      root.style.removeProperty('--sm-desmos-split-height');
    }
    root.classList.toggle('sm-desmos-resizing', active && resizing);
  }

  private clearDocumentSplitState(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.document.documentElement;
    root.classList.remove('sm-desmos-split-active', 'sm-desmos-resizing');
    root.style.removeProperty('--sm-desmos-split-width');
    root.style.removeProperty('--sm-desmos-split-height');
  }

  private triggerDesmosResize(): void {
    if (this.isDesmosReady) {
      setTimeout(() => {
        this.postToDesmosFrame({ type: 'desmos:resize' });
      }, 100);
    }
  }

  private clearFrameReadyFallbackTimer(): void {
    if (this.frameReadyFallbackTimer !== null) {
      clearTimeout(this.frameReadyFallbackTimer);
      this.frameReadyFallbackTimer = null;
    }
  }

  private syncDesmosFrameElement(frameEl: HTMLIFrameElement | null): void {
    if (frameEl && isPlatformBrowser(this.platformId)) {
      if (this.desmosFrameElement !== frameEl) {
        this.clearFrameReadyFallbackTimer();
        this.teardownDesmosChannel();
        this.desmosFrameElement = frameEl;
        this.isDesmosReady = false;
        this.isEngineLoading.set(true);
      }
    } else if (!frameEl) {
      this.clearFrameReadyFallbackTimer();
      this.teardownDesmosChannel();
      this.desmosFrameElement = null;
      this.isDesmosReady = false;
      this.isEngineLoading.set(false);
    }
  }

  // Active Calculator Configuration via Factory
  readonly config = computed(() => {
    try {
      return CalculatorModalFactory.resolveCalculator(this.calculatorType());
    } catch {
      return CalculatorModalFactory.resolveCalculator('NONE');
    }
  });

  // Quick Curricular Function Shortcuts for Eng. Heba's Students
  readonly presets: CalculatorPreset[] = [
    { labelAr: 'دالة تربيعية', labelEn: 'Quadratic', latex: 'y=x^2-4' },
    { labelAr: 'دالة جيبية', labelEn: 'Sine Wave', latex: 'y=\\sin(x)' },
    { labelAr: 'دالة أسية', labelEn: 'Exponential', latex: 'y=e^x' },
    { labelAr: 'معادلة خطية', labelEn: 'Linear', latex: 'y=2x+1' },
    { labelAr: 'دالة لوغاريتمية', labelEn: 'Logarithmic', latex: 'y=\\ln(x)' }
  ];

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      const w = window.innerWidth;
      if (w < 640) {
        this.position.set({ x: 8, y: 68 });
      } else if (w < 1024) {
        this.position.set({ x: 16, y: 88 });
      } else {
        this.position.set({ x: Math.max(20, Math.floor((w - 860) / 2)), y: 88 });
      }
    }
  }

  ngOnDestroy(): void {
    this.clearDocumentSplitState();
    this.clearFrameReadyFallbackTimer();
    this.teardownDesmosChannel();
    this.desmosFrameElement = null;
    this.isDesmosReady = false;
  }

  onDesmosFrameLoad(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.syncDesmosFrameElement(this.desmosFrameRef()?.nativeElement ?? this.desmosFrameElement);
    this.clearFrameReadyFallbackTimer();
    this.initiateDesmosHandshake();
    this.frameReadyFallbackTimer = setTimeout(() => {
      this.frameReadyFallbackTimer = null;
      this.isEngineLoading.set(false);
    }, 3500);
  }

  @HostListener('window:message', ['$event'])
  onDesmosFrameMessage(event: MessageEvent): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.syncDesmosFrameElement(this.desmosFrameRef()?.nativeElement ?? this.desmosFrameElement);
    if (!this.desmosFrameElement?.contentWindow) return;
    // Opaque sandboxed iframe ("null" origin): verify exact iframe Window reference
    if (event.source !== this.desmosFrameElement.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    // Only accept the boot signal on window; all ready/error/command traffic flows over MessageChannel
    if (data.type === 'desmos:boot') {
      this.initiateDesmosHandshake();
    }
  }

  private generateSessionNonce(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
    return `desmos_${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}`.padEnd(24, '0');
  }

  private initiateDesmosHandshake(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const frame = this.desmosFrameElement;
    if (!frame?.contentWindow || typeof MessageChannel === 'undefined') return;
    if (this.handshakeInitiatedForFrame === frame && this.desmosPort) return;

    this.teardownDesmosChannel();

    const channel = new MessageChannel();
    const nonce = this.generateSessionNonce();
    this.desmosPort = channel.port1;
    this.sessionNonce = nonce;
    this.handshakeInitiatedForFrame = frame;

    this.desmosPort.onmessage = (event: MessageEvent) => {
      this.handleDesmosPortMessage(event);
    };
    this.desmosPort.start?.();

    try {
      // Target origin '*' is required for opaque ("null") sandboxed iframes;
      // confidentiality & authenticity are enforced by transferring port2 directly to frame.contentWindow + nonce.
      frame.contentWindow.postMessage(
        { type: 'desmos:init', nonce },
        '*',
        [channel.port2]
      );
    } catch {
      this.teardownDesmosChannel();
    }
  }

  private handleDesmosPortMessage(event: MessageEvent): void {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (!this.sessionNonce || data.nonce !== this.sessionNonce) return;

    if (data.type === 'desmos:ready') {
      this.isDesmosReady = true;
      this.isEngineLoading.set(false);
      if (this.frameReadyFallbackTimer !== null) {
        clearTimeout(this.frameReadyFallbackTimer);
        this.frameReadyFallbackTimer = null;
      }
      if (this.initialExpression()) {
        this.postToDesmosFrame({
          type: 'desmos:setExpression',
          id: 'initial_expr',
          latex: this.initialExpression()
        });
      }
    } else if (data.type === 'desmos:error') {
      this.isEngineLoading.set(false);
    }
  }

  private teardownDesmosChannel(): void {
    if (this.desmosPort) {
      try {
        this.desmosPort.onmessage = null;
        this.desmosPort.close();
      } catch {
        // Ignore close errors
      }
      this.desmosPort = null;
    }
    this.sessionNonce = null;
    this.handshakeInitiatedForFrame = null;
  }

  private postToDesmosFrame(payload: Record<string, unknown>): boolean {
    if (!isPlatformBrowser(this.platformId) || !this.desmosPort || !this.sessionNonce) {
      return false;
    }
    try {
      this.desmosPort.postMessage({ ...payload, nonce: this.sessionNonce });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Starts modal dragging on header grip (auto-undocks into floating mode if docked).
   */
  startDrag(event: MouseEvent | TouchEvent): void {
    if (this.isMaximized()) return;
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button, a, input, select, textarea')) {
      return;
    }
    if (this.isDocked() && !this.isCollapsed()) {
      this.isDocked.set(false);
    }
    this.isDragging.set(true);

    const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
    const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;

    this.dragStartX = clientX;
    this.dragStartY = clientY;
    this.initialPosX = this.position().x;
    this.initialPosY = this.position().y;
  }

  startSplitResize(event: MouseEvent | TouchEvent): void {
    if (!this.isSplitActive() || !isPlatformBrowser(this.platformId)) return;
    event.preventDefault();
    event.stopPropagation();
    this.isResizingSplit.set(true);
  }

  @HostListener('window:mousemove', ['$event'])
  @HostListener('window:touchmove', ['$event'])
  onDragMove(event: MouseEvent | TouchEvent): void {
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.isResizingSplit()) {
      const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
      const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;
      const screenW = Math.max(1, window.innerWidth);
      const screenH = Math.max(1, window.innerHeight);

      if (screenW >= 768) {
        const isRtl =
          this.document.documentElement.dir === 'rtl' ||
          getComputedStyle(this.document.documentElement).direction === 'rtl';
        const rawWidthPx = isRtl ? clientX : screenW - clientX;
        const vw = Math.round((rawWidthPx / screenW) * 100);
        this.splitWidthVw.set(Math.max(32, Math.min(64, vw)));
      } else {
        const rawHeightPx = screenH - clientY;
        const dvh = Math.round((rawHeightPx / screenH) * 100);
        this.splitHeightDvh.set(Math.max(32, Math.min(66, dvh)));
      }
      return;
    }

    if (!this.isDragging()) return;

    const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
    const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;

    const deltaX = clientX - this.dragStartX;
    const deltaY = clientY - this.dragStartY;

    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const modalW = screenW < 640 ? screenW - 16 : Math.min(860, screenW - 20);
    const minX = 4;
    const maxX = Math.max(4, screenW - modalW - 4);
    const newX = Math.max(minX, Math.min(maxX, this.initialPosX + deltaX));
    const minClearance = screenW < 640 ? 64 : 80;
    const newY = Math.max(minClearance + 4, Math.min(screenH - 100, this.initialPosY + deltaY));

    this.position.set({ x: newX, y: newY });
  }

  @HostListener('window:mouseup')
  @HostListener('window:touchend')
  onDragEnd(): void {
    if (this.isResizingSplit()) {
      this.isResizingSplit.set(false);
      this.triggerDesmosResize();
    }
    if (this.isDragging()) {
      this.isDragging.set(false);
    }
  }

  toggleDockMode(): void {
    const next = !this.isDocked();
    this.isDocked.set(next);
    if (next) {
      this.isMaximized.set(false);
      this.isCollapsed.set(false);
    }
    this.triggerDesmosResize();
  }

  togglePresets(): void {
    this.showPresets.update((v) => !v);
    this.triggerDesmosResize();
  }

  toggleCollapse(): void {
    this.isCollapsed.update(v => !v);
    this.triggerDesmosResize();
  }

  toggleMaximize(): void {
    this.isMaximized.update(v => !v);
    this.triggerDesmosResize();
  }

  closeModal(): void {
    this.isOpen.set(false);
    this.closed.emit();
  }

  /**
   * Directly plots preset function into Desmos and shows feedback.
   */
  applyPreset(preset: CalculatorPreset): void {
    if (this.isDesmosReady && this.postToDesmosFrame({
      type: 'desmos:setExpression',
      id: `preset_${Date.now()}`,
      latex: preset.latex
    })) {
      this.copiedNotification.set(`تم رسم "${preset.labelAr}" مباشرة!`);
      setTimeout(() => this.copiedNotification.set(null), 3000);
    } else if (isPlatformBrowser(this.platformId)) {
      navigator.clipboard?.writeText(preset.latex).then(() => {
        this.copiedNotification.set(`تم نسخ "${preset.labelAr}"!`);
        setTimeout(() => this.copiedNotification.set(null), 3000);
      });
    }
  }
}
