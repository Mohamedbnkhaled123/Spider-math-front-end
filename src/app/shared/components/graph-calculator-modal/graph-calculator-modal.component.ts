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
  ViewChild,
  ElementRef,
  OnInit,
  OnDestroy
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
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
  styleUrls: ['./graph-calculator-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GraphCalculatorModalComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);

  // Inputs & Outputs
  readonly isOpen = model<boolean>(false);
  readonly calculatorType = input<CalculatorType>('DESMOS');
  readonly initialExpression = input<string>('');
  readonly closed = output<void>();

  // State Signals
  readonly isCollapsed = signal<boolean>(false);
  readonly isMaximized = signal<boolean>(false);
  readonly position = signal<CalculatorCoordinates>({ x: 20, y: 70 });
  readonly isDragging = signal<boolean>(false);
  readonly isEngineLoading = signal<boolean>(false);
  readonly copiedNotification = signal<string | null>(null);

  // Dragging mechanics
  private dragStartX = 0;
  private dragStartY = 0;
  private initialPosX = 0;
  private initialPosY = 0;

  // Desmos Sandbox Frame Bridge
  private desmosFrameElement: HTMLIFrameElement | null = null;
  private isDesmosReady = false;
  private frameReadyFallbackTimer: ReturnType<typeof setTimeout> | null = null;

  @ViewChild('desmosFrame') set desmosFrame(
    elementRef: ElementRef<HTMLIFrameElement> | undefined
  ) {
    if (elementRef && isPlatformBrowser(this.platformId)) {
      this.desmosFrameElement = elementRef.nativeElement;
      this.isDesmosReady = false;
      this.isEngineLoading.set(true);
    } else if (!elementRef) {
      this.desmosFrameElement = null;
      this.isDesmosReady = false;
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
    if (this.frameReadyFallbackTimer !== null) {
      clearTimeout(this.frameReadyFallbackTimer);
      this.frameReadyFallbackTimer = null;
    }
    this.desmosFrameElement = null;
    this.isDesmosReady = false;
  }

  onDesmosFrameLoad(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.frameReadyFallbackTimer !== null) {
      clearTimeout(this.frameReadyFallbackTimer);
    }
    this.frameReadyFallbackTimer = setTimeout(() => {
      this.frameReadyFallbackTimer = null;
      this.isEngineLoading.set(false);
    }, 3500);
  }

  @HostListener('window:message', ['$event'])
  onDesmosFrameMessage(event: MessageEvent): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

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

  private postToDesmosFrame(payload: Record<string, unknown>): boolean {
    if (!isPlatformBrowser(this.platformId) || !this.desmosFrameElement?.contentWindow) {
      return false;
    }
    try {
      this.desmosFrameElement.contentWindow.postMessage(payload, window.location.origin);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Starts modal dragging on header grip.
   */
  startDrag(event: MouseEvent | TouchEvent): void {
    if (this.isMaximized()) return;
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button, a, input, select, textarea')) {
      return;
    }
    this.isDragging.set(true);

    const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX;
    const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY;

    this.dragStartX = clientX;
    this.dragStartY = clientY;
    this.initialPosX = this.position().x;
    this.initialPosY = this.position().y;
  }

  @HostListener('window:mousemove', ['$event'])
  @HostListener('window:touchmove', ['$event'])
  onDragMove(event: MouseEvent | TouchEvent): void {
    if (!this.isDragging() || !isPlatformBrowser(this.platformId)) return;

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
    if (this.isDragging()) {
      this.isDragging.set(false);
    }
  }

  toggleCollapse(): void {
    this.isCollapsed.update(v => !v);
  }

  toggleMaximize(): void {
    this.isMaximized.update(v => !v);
    if (this.isDesmosReady) {
      setTimeout(() => {
        this.postToDesmosFrame({ type: 'desmos:resize' });
      }, 100);
    }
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
