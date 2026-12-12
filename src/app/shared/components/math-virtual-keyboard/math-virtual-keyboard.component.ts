import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  model,
  input,
  output,
  effect,
  inject,
  viewChild,
  ElementRef,
  OnDestroy,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import katex from 'katex';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  ensureKatexStylesLoaded,
  normalizeForKaTeX,
  sanitizeKatexRenderedHtml
} from '../math-formula/math-formula.models';
import {
  MathKeyboardCategory,
  MATH_CATEGORY_TABS,
  MATH_KEYBOARD_KEYS,
  NUMERIC_KEYPAD_KEYS,
  IMathSymbolKey,
  IVisualTemplate,
  IVisualMathEditorTarget,
  MatrixBracketStyle,
  VisualTemplateType,
  IParsedMathSymbol,
  createVisualTemplate,
  compileTemplateLatex,
  parseMathSymbolsFromText,
  parseLatexToVisualTemplate,
  findSymbolAtCursor
} from './math-virtual-keyboard.models';
import { FloatingDragController } from './floating-drag-controller.util';
import {
  bindNativeInputListeners,
  commitNativeInputValue,
  computeBackspacedNativeValue,
  computeInsertedNativeValue,
  isVisualMathEditorTarget,
  MathKeyboardTarget,
  resizeMatrixTemplate,
  restoreTargetNativeInputMode,
  selectTemplateSlot,
  suppressTargetNativeInputMode,
  updateMatrixTemplateStyle,
  updateTemplateSlotValue
} from './math-template-session.helper';

const KEY_KATEX_HTML_CACHE = new Map<string, string>();

function renderStaticKeyKatex(displayLatex: string): string {
  const cached = KEY_KATEX_HTML_CACHE.get(displayLatex);
  if (cached !== undefined) return cached;
  ensureKatexStylesLoaded();
  try {
    const html = sanitizeKatexRenderedHtml(
      katex.renderToString(displayLatex, {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
        output: 'html'
      })
    );
    KEY_KATEX_HTML_CACHE.set(displayLatex, html);
    return html;
  } catch {
    return '';
  }
}

@Component({
  selector: 'app-math-virtual-keyboard',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './math-virtual-keyboard.component.html',
  styleUrl: './math-virtual-keyboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MathVirtualKeyboardComponent implements OnDestroy {
  readonly langService = inject(LangService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly safeKeyHtmlCache = new Map<string, SafeHtml>();

  readonly isOpen = model<boolean>(false);
  readonly targetInput = input<MathKeyboardTarget | null>(null);
  readonly valueChange = output<string>();

  readonly keyboardContainerRef = viewChild<ElementRef<HTMLElement>>('keyboardContainer');
  private readonly dragController = new FloatingDragController();
  readonly dragPosition = this.dragController.dragPosition;
  readonly isDragging = this.dragController.isDragging;

  readonly activeCategory = signal<MathKeyboardCategory>('BASIC');
  readonly previewFormula = signal<string>('');
  readonly isNativeMobileKeyboardActive = signal<boolean>(false);
  readonly activeVisualTemplate = signal<IVisualTemplate | null>(null);
  readonly activeCursorPos = signal<number>(0);
  readonly editingSymbolRange = signal<{ start: number; end: number } | null>(null);
  readonly editingVisualAtom = signal<{
    editor: IVisualMathEditorTarget;
    atomId: string;
    originalLatex: string;
  } | null>(null);
  readonly justCopiedSymbol = signal<boolean>(false);
  private copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  readonly parsedMathSymbols = computed<IParsedMathSymbol[]>(() =>
    parseMathSymbolsFromText(this.previewFormula())
  );
  readonly symbolAtCursor = computed<IParsedMathSymbol | null>(() =>
    findSymbolAtCursor(this.parsedMathSymbols(), this.activeCursorPos())
  );
  readonly templateKaTeXPreview = computed<string>(() => {
    const tmpl = this.activeVisualTemplate();
    return tmpl ? compileTemplateLatex(tmpl) : '';
  });
  readonly templateLivePreviewHtml = computed<SafeHtml | null>(() => {
    const latex = this.templateKaTeXPreview();
    if (!latex) return null;
    ensureKatexStylesLoaded();
    try {
      const html = sanitizeKatexRenderedHtml(
        katex.renderToString(normalizeForKaTeX(latex), {
          displayMode: false,
          throwOnError: false,
          strict: 'ignore',
          output: 'html'
        })
      );
      return this.sanitizer.bypassSecurityTrustHtml(html);
    } catch {
      return null;
    }
  });
  readonly isVisualEditorTarget = computed(() => isVisualMathEditorTarget(this.targetInput()));
  readonly categoryTabs = computed(() => MATH_CATEGORY_TABS);
  readonly numericKeys = computed(() => NUMERIC_KEYPAD_KEYS);
  readonly visibleKeys = computed(() =>
    MATH_KEYBOARD_KEYS.filter((key) => key.category === this.activeCategory())
  );

  constructor() {
    effect((onCleanup) => {
      const open = this.isOpen();
      const el = this.targetInput();

      if (open) {
        ensureKatexStylesLoaded();
      }

      if (open && el) {
        if (typeof el.isConnected === 'boolean' && !el.isConnected) {
          this.isOpen.set(false);
          return;
        }
        suppressTargetNativeInputMode(el);
        this.isNativeMobileKeyboardActive.set(false);

        if (isVisualMathEditorTarget(el)) {
          this.previewFormula.set(el.getRawValue());
          onCleanup(() => el.setInputMode('text'));
          return;
        }

        this.activeVisualTemplate.set(null);
        this.editingSymbolRange.set(null);
        this.editingVisualAtom.set(null);
        this.previewFormula.set(el.value);
        this.activeCursorPos.set(el.selectionStart ?? el.value.length);

        const unbind = bindNativeInputListeners(el, (val, cursor) => {
          this.previewFormula.set(val);
          this.activeCursorPos.set(cursor);
        });
        onCleanup(unbind);
      } else if (el) {
        restoreTargetNativeInputMode(el);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.copyFeedbackTimer) {
      clearTimeout(this.copyFeedbackTimer);
      this.copyFeedbackTimer = null;
    }
    this.dragController.destroy();
  }

  selectCategory(category: MathKeyboardCategory): void {
    this.activeCategory.set(category);
  }

  openVisualTemplate(type: VisualTemplateType): void {
    this.editingSymbolRange.set(null);
    this.editingVisualAtom.set(null);
    this.activeVisualTemplate.set(createVisualTemplate(type));
  }

  openVisualAtomEditor(editor: IVisualMathEditorTarget, atomId: string, rawLatex: string): void {
    const tmpl = parseLatexToVisualTemplate(rawLatex);
    if (!tmpl) return;
    this.editingSymbolRange.set(null);
    this.editingVisualAtom.set({ editor, atomId, originalLatex: rawLatex });
    this.activeVisualTemplate.set(tmpl);
    this.previewFormula.set(editor.getRawValue());
  }

  editExistingSymbol(symbol: IParsedMathSymbol): void {
    this.editingVisualAtom.set(null);
    this.editingSymbolRange.set({ start: symbol.startIndex, end: symbol.endIndex });
    this.activeVisualTemplate.set(symbol.template);
  }

  copyEditingSymbol(): void {
    const tmpl = this.activeVisualTemplate();
    const atomCtx = this.editingVisualAtom();
    const latexToCopy = tmpl ? compileTemplateLatex(tmpl) : atomCtx?.originalLatex || '';
    if (!latexToCopy) return;

    const markCopied = () => {
      this.justCopiedSymbol.set(true);
      if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
      this.copyFeedbackTimer = setTimeout(() => {
        this.justCopiedSymbol.set(false);
        this.copyFeedbackTimer = null;
      }, 1500);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(latexToCopy).then(markCopied, () => {
        this.fallbackCopyText(latexToCopy);
        markCopied();
      });
      return;
    }

    this.fallbackCopyText(latexToCopy);
    markCopied();
  }

  private fallbackCopyText(text: string): void {
    if (typeof document === 'undefined') return;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // Ignore unsupported execCommand environments
    } finally {
      document.body.removeChild(ta);
    }
  }

  deleteEditingSymbol(): void {
    const atomCtx = this.editingVisualAtom();
    if (atomCtx) {
      atomCtx.editor.deleteAtom(atomCtx.atomId);
      this.previewFormula.set(atomCtx.editor.getRawValue());
      this.resetTemplateSession();
      return;
    }

    const range = this.editingSymbolRange();
    const el = this.getConnectedTarget();
    if (range && el && !isVisualMathEditorTarget(el)) {
      this.ensureInputModeSuppression(el);
      this.commitElementValue(
        el,
        el.value.slice(0, range.start) + el.value.slice(range.end),
        range.start
      );
    }
    this.resetTemplateSession();
  }

  cancelVisualTemplate(): void {
    const atomCtx = this.editingVisualAtom();
    if (atomCtx) {
      atomCtx.editor.updateAtomLatex(atomCtx.atomId, atomCtx.originalLatex);
      this.previewFormula.set(atomCtx.editor.getRawValue());
    }
    this.resetTemplateSession();
  }

  selectSlot(index: number): void {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return;
    const next = selectTemplateSlot(tmpl, index);
    if (next) this.activeVisualTemplate.set(next);
  }

  nextSlot(): void {
    const tmpl = this.activeVisualTemplate();
    if (tmpl) this.selectSlot((tmpl.activeSlotIndex + 1) % tmpl.slots.length);
  }

  updateSlotValue(index: number, val: string): void {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return;
    const nextTmpl = updateTemplateSlotValue(tmpl, index, val);
    if (!nextTmpl) return;
    this.activeVisualTemplate.set(nextTmpl);
    this.syncEditingAtomLive(nextTmpl);
  }

  onSlotDirectInput(index: number, event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (inputEl) this.updateSlotValue(index, inputEl.value);
  }

  setMatrixStyle(style: MatrixBracketStyle): void {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return;
    const nextTmpl = updateMatrixTemplateStyle(tmpl, style);
    if (!nextTmpl) return;
    this.activeVisualTemplate.set(nextTmpl);
    this.syncEditingAtomLive(nextTmpl);
  }

  resizeMatrix(deltaRows: number, deltaCols: number): void {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return;
    const nextTmpl = resizeMatrixTemplate(tmpl, deltaRows, deltaCols);
    if (!nextTmpl) return;
    this.activeVisualTemplate.set(nextTmpl);
    this.syncEditingAtomLive(nextTmpl);
  }

  applyVisualTemplate(): void {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return;

    const atomCtx = this.editingVisualAtom();
    const latex = compileTemplateLatex(tmpl);
    const range = this.editingSymbolRange();

    this.activeVisualTemplate.set(null);
    this.editingSymbolRange.set(null);

    if (atomCtx) {
      atomCtx.editor.updateAtomLatex(atomCtx.atomId, latex);
      this.previewFormula.set(atomCtx.editor.getRawValue());
      this.editingVisualAtom.set(null);
      return;
    }

    const el = this.getConnectedTarget();
    if (!el) {
      this.previewFormula.update((prev) => prev + latex);
      return;
    }

    this.ensureInputModeSuppression(el);
    if (isVisualMathEditorTarget(el)) {
      el.insertMathAtom(latex);
      this.previewFormula.set(el.getRawValue());
      return;
    }

    if (range) {
      const nextVal = el.value.slice(0, range.start) + latex + el.value.slice(range.end);
      this.commitElementValue(el, nextVal, range.start + latex.length);
    } else {
      this.insertSymbolDirect(latex);
    }
  }

  preventFocusLoss(event: Event): void {
    if (
      typeof PointerEvent !== 'undefined' &&
      event instanceof PointerEvent &&
      event.pointerType === 'touch'
    ) {
      return;
    }
    event.preventDefault();
  }

  getKeyDisplayHtml(key: IMathSymbolKey): SafeHtml | null {
    if (!key.displayLatex) return null;
    const cached = this.safeKeyHtmlCache.get(key.displayLatex);
    if (cached) return cached;
    const rawHtml = renderStaticKeyKatex(key.displayLatex);
    if (!rawHtml) return null;
    const safe = this.sanitizer.bypassSecurityTrustHtml(rawHtml);
    this.safeKeyHtmlCache.set(key.displayLatex, safe);
    return safe;
  }

  getKeyTooltip(key: IMathSymbolKey): string | null {
    const tip = this.langService.isArabic() ? key.titleAr : key.titleEn;
    return tip || key.ariaLabel || null;
  }

  insertSymbol(
    latexCode: string,
    cursorOffset = 0,
    templateType?: VisualTemplateType,
    insertAsAtom?: boolean
  ): void {
    if (this.appendToActiveSlot(latexCode)) return;

    const matchedKey = MATH_KEYBOARD_KEYS.find((k) => k.latex === latexCode || k.label === latexCode);
    const effectiveTemplate = templateType || matchedKey?.templateType;

    if (effectiveTemplate) {
      const atCursor = this.symbolAtCursor();
      const matchesCursorType =
        !!atCursor &&
        (atCursor.type === effectiveTemplate ||
          (atCursor.type === 'LOG' && effectiveTemplate === 'LOG_BASE'));
      if (matchesCursorType) this.editExistingSymbol(atCursor);
      else this.openVisualTemplate(effectiveTemplate);
      return;
    }

    const shouldInsertAtom = insertAsAtom ?? matchedKey?.insertAsAtom ?? false;
    this.insertSymbolDirect(latexCode, cursorOffset, shouldInsertAtom);
  }

  insertNumeric(value: string): void {
    if (this.appendToActiveSlot(value)) return;
    this.insertSymbolDirect(value);
  }

  insertDelimiter(type: 'INLINE' | 'BLOCK'): void {
    const el = this.getConnectedTarget();
    if (isVisualMathEditorTarget(el)) return;
    const delimiter = type === 'BLOCK' ? '$$  $$' : '$  $';
    const offset = type === 'BLOCK' ? 2 : 1;

    if (!el) {
      this.previewFormula.update((prev) => prev + delimiter);
      return;
    }
    this.ensureInputModeSuppression(el);
    const { nextValue } = computeInsertedNativeValue(el, delimiter);
    const start = el.selectionStart ?? el.value.length;
    this.commitElementValue(el, nextValue, start + offset);
  }

  handleBackspace(): void {
    const tmpl = this.activeVisualTemplate();
    if (tmpl) {
      const idx = tmpl.activeSlotIndex;
      this.updateSlotValue(idx, (tmpl.slots[idx]?.value ?? '').slice(0, -1));
      return;
    }

    const el = this.getConnectedTarget();
    if (!el) {
      this.previewFormula.update((prev) => prev.slice(0, -1));
      return;
    }

    this.ensureInputModeSuppression(el);
    if (isVisualMathEditorTarget(el)) {
      el.backspace();
      this.previewFormula.set(el.getRawValue());
      return;
    }

    const result = computeBackspacedNativeValue(el);
    if (result) this.commitElementValue(el, result.nextValue, result.nextCursorPos);
  }

  handleSpace(): void {
    if (this.appendToActiveSlot(' ')) return;
    this.insertSymbolDirect(' ');
  }

  handleClear(): void {
    const tmpl = this.activeVisualTemplate();
    if (tmpl) {
      this.updateSlotValue(tmpl.activeSlotIndex, '');
      return;
    }

    const el = this.getConnectedTarget();
    if (el) {
      this.ensureInputModeSuppression(el);
      if (isVisualMathEditorTarget(el)) {
        el.clear();
        this.previewFormula.set('');
        return;
      }
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this.previewFormula.set('');
    this.activeCursorPos.set(0);
    this.valueChange.emit('');
  }

  toggleNativeKeyboard(): void {
    const el = this.getConnectedTarget();
    if (!el) return;

    if (this.isNativeMobileKeyboardActive()) {
      suppressTargetNativeInputMode(el);
      this.isNativeMobileKeyboardActive.set(false);
    } else {
      restoreTargetNativeInputMode(el);
      this.isNativeMobileKeyboardActive.set(true);
      el.focus();
    }
  }

  @HostListener('document:pointerdown')
  onDocumentPointerDown(): void {
    if (!this.isOpen()) return;
    const el = this.targetInput();
    if (el && typeof el.isConnected === 'boolean' && !el.isConnected) {
      this.close();
    }
  }

  @HostListener('window:resize')
  @HostListener('window:orientationchange')
  onWindowResize(): void {
    this.dragController.reclampOnResize(this.keyboardContainerRef()?.nativeElement);
  }

  onDragStart(event: PointerEvent): void {
    this.dragController.start(event, this.keyboardContainerRef()?.nativeElement);
  }

  onDragMove(event: PointerEvent): void {
    this.dragController.onDragMove(event);
  }

  onDragEnd(event: PointerEvent): void {
    this.dragController.onDragEnd(event);
  }

  resetDragPosition(): void {
    this.dragController.reset();
  }

  close(): void {
    this.resetTemplateSession();
    restoreTargetNativeInputMode(this.targetInput());
    this.isNativeMobileKeyboardActive.set(false);
    this.isOpen.set(false);
  }

  private resetTemplateSession(): void {
    this.activeVisualTemplate.set(null);
    this.editingVisualAtom.set(null);
    this.editingSymbolRange.set(null);
    this.justCopiedSymbol.set(false);
    if (this.copyFeedbackTimer) {
      clearTimeout(this.copyFeedbackTimer);
      this.copyFeedbackTimer = null;
    }
  }

  private getConnectedTarget(): MathKeyboardTarget | null {
    const el = this.targetInput();
    if (!el) return null;
    if (typeof el.isConnected === 'boolean' && !el.isConnected) {
      this.close();
      return null;
    }
    return el;
  }

  private appendToActiveSlot(chunk: string): boolean {
    const tmpl = this.activeVisualTemplate();
    if (!tmpl) return false;
    const idx = tmpl.activeSlotIndex;
    this.updateSlotValue(idx, (tmpl.slots[idx]?.value ?? '') + chunk);
    return true;
  }

  private commitElementValue(
    el: HTMLInputElement | HTMLTextAreaElement,
    nextValue: string,
    cursorPos: number
  ): void {
    const { syncedValue, syncedCursorPos } = commitNativeInputValue(el, nextValue, cursorPos);
    this.previewFormula.set(syncedValue);
    this.activeCursorPos.set(syncedCursorPos);
    this.valueChange.emit(nextValue);
  }

  private syncEditingAtomLive(tmpl: IVisualTemplate): void {
    const atomCtx = this.editingVisualAtom();
    if (!atomCtx) return;
    atomCtx.editor.updateAtomLatex(atomCtx.atomId, compileTemplateLatex(tmpl));
    this.previewFormula.set(atomCtx.editor.getRawValue());
  }

  private ensureInputModeSuppression(el: MathKeyboardTarget): void {
    if (this.isNativeMobileKeyboardActive()) {
      suppressTargetNativeInputMode(el);
      this.isNativeMobileKeyboardActive.set(false);
    }
  }

  private insertSymbolDirect(latexCode: string, cursorOffset = 0, insertAsAtom = false): void {
    const el = this.getConnectedTarget();
    if (!el) {
      this.previewFormula.update((prev) => prev + latexCode);
      return;
    }

    this.ensureInputModeSuppression(el);
    if (isVisualMathEditorTarget(el)) {
      if (insertAsAtom) {
        el.insertMathAtom(latexCode);
      } else {
        el.insertTextOrSymbol(latexCode, cursorOffset);
      }
      this.previewFormula.set(el.getRawValue());
      return;
    }

    const { nextValue, nextCursorPos } = computeInsertedNativeValue(el, latexCode, cursorOffset);
    this.commitElementValue(el, nextValue, nextCursorPos);
  }
}
