import {
  Component,
  ChangeDetectionStrategy,
  ViewEncapsulation,
  input,
  output,
  signal,
  computed,
  viewChild,
  ElementRef,
  effect
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import {
  IVisualMathEditorTarget,
  toVisualMath
} from '../math-virtual-keyboard/math-virtual-keyboard.models';
import {
  normalizeForKaTeX,
  parseMathTokens,
  resolveMathTextDirection
} from '../math-formula/math-formula.models';
import { extractSpiderMathPayloadFromHtml } from '../../utils/question-copy.util';
import {
  decomposeMathExpression,
  renderAtomKatexHtml,
  nextVisualAtomId,
  VisualEditorNode
} from './visual-math-editor.models';
import {
  captureValidCursorRange,
  createMathRunSpan,
  createVisualAtomElement,
  deleteSelectedRangeCleanly,
  executeSmartSurfaceBackspace,
  insertDomNodeAtSavedRange,
  renderRawValueIntoSurface,
  serializeRangeToLatex,
  serializeSurfaceToLatex
} from './visual-math-dom.helper';

import type { IVisualAtomEditRequest } from './visual-math-editor.models';
export type { IVisualAtomEditRequest } from './visual-math-editor.models';

@Component({
  selector: 'app-visual-math-editor',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './visual-math-editor.component.html',
  styleUrl: './visual-math-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None
})
export class VisualMathEditorComponent implements IVisualMathEditorTarget {
  readonly value = input<string>('');
  readonly multiline = input<boolean>(true);
  readonly placeholder = input<string>('');
  readonly ariaLabel = input<string>('');
  readonly showKeyboardButton = input<boolean>(false);
  readonly keyboardButtonTitle = input<string>('فتح الكيبورد الرياضي');
  readonly dataOptIndex = input<number | null>(null);
  readonly dataAnsIndex = input<number | null>(null);

  readonly valueChange = output<string>();
  readonly editorFocused = output<VisualMathEditorComponent>();
  readonly keyboardRequested = output<VisualMathEditorComponent>();
  readonly atomEditRequested = output<IVisualAtomEditRequest>();
  readonly pasted = output<string>();

  readonly surfaceEl = viewChild<ElementRef<HTMLDivElement>>('surfaceEl');
  readonly currentInputMode = signal<'none' | 'text'>('text');
  readonly activeAtomId = signal<string | null>(null);

  private readonly atomLatexMap = new Map<string, string>();
  private readonly liveRawText = signal<string>('');
  private lastSyncedRawValue: string | null = null;
  private savedRange: Range | null = null;

  readonly resolvedDir = computed<'auto' | 'rtl' | 'ltr'>(() => {
    const raw = this.liveRawText() || this.value() || '';
    return raw.trim() ? resolveMathTextDirection(raw, 'auto') : 'auto';
  });

  get isConnected(): boolean {
    return this.surfaceEl()?.nativeElement?.isConnected ?? false;
  }

  constructor() {
    effect(() => {
      const incoming = this.value() ?? '';
      const surface = this.surfaceEl()?.nativeElement;
      if (!surface || incoming === this.lastSyncedRawValue) return;
      renderRawValueIntoSurface(surface, incoming, this.atomLatexMap, this.activeAtomId());
      this.liveRawText.set(incoming);
      this.lastSyncedRawValue = incoming;
    });

    effect(() => {
      const activeId = this.activeAtomId();
      const surface = this.surfaceEl()?.nativeElement;
      if (!surface) return;
      surface.querySelectorAll('.vme-math-atom').forEach((el) => {
        if (el.getAttribute('data-atom-id') === activeId) {
          el.classList.add('is-active');
        } else {
          el.classList.remove('is-active');
        }
      });
    });
  }

  private emitFromDom(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const raw = serializeSurfaceToLatex(surface, this.atomLatexMap);
    this.liveRawText.set(raw);
    this.lastSyncedRawValue = raw;
    this.valueChange.emit(raw);
  }

  onSurfaceInput(): void {
    this.saveCursorSelection();
    this.emitFromDom();
  }

  onSurfaceFocus(): void {
    this.saveCursorSelection();
    this.editorFocused.emit(this);
  }

  onSurfaceBlur(): void {
    this.saveCursorSelection();
  }

  onSurfaceClick(event: MouseEvent): void {
    const surface = this.surfaceEl()?.nativeElement;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (
      event.shiftKey ||
      (sel &&
        !sel.isCollapsed &&
        sel.rangeCount > 0 &&
        surface &&
        surface.contains(sel.getRangeAt(0).commonAncestorContainer) &&
        sel.toString().length > 0)
    ) {
      this.saveCursorSelection();
      return;
    }

    const targetEl = event.target as HTMLElement | null;
    const atomEl = targetEl?.closest('.vme-math-atom') as HTMLElement | null;
    if (atomEl) {
      event.preventDefault();
      event.stopPropagation();
      const atomId = atomEl.getAttribute('data-atom-id') || '';
      const latex = this.atomLatexMap.get(atomId) || '';
      this.activeAtomId.set(atomId);
      this.editorFocused.emit(this);
      this.atomEditRequested.emit({ editor: this, atomId, latex });
      return;
    }

    this.activeAtomId.set(null);
    this.saveCursorSelection();
  }

  onSurfaceCopy(event: ClipboardEvent): void {
    const copied = this.resolveCopyTextFromSurface();
    if (!copied) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', copied);
  }

  onSurfaceCut(event: ClipboardEvent): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;

    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    const range =
      sel && sel.rangeCount > 0 && !sel.isCollapsed && surface.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : null;

    if (range) {
      const copied = serializeRangeToLatex(surface, range, this.atomLatexMap);
      if (!copied) return;
      event.preventDefault();
      event.clipboardData?.setData('text/plain', copied);
      this.savedRange = deleteSelectedRangeCleanly(surface, range);
      this.activeAtomId.set(null);
      this.emitFromDom();
      return;
    }

    const activeId = this.activeAtomId();
    if (activeId) {
      const latex = this.atomLatexMap.get(activeId) || '';
      if (!latex) return;
      event.preventDefault();
      event.clipboardData?.setData('text/plain', latex);
      this.deleteAtom(activeId);
    }
  }

  private resolveCopyTextFromSurface(): string {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return '';

    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (
      sel &&
      sel.rangeCount > 0 &&
      !sel.isCollapsed &&
      surface.contains(sel.getRangeAt(0).commonAncestorContainer)
    ) {
      return serializeRangeToLatex(surface, sel.getRangeAt(0), this.atomLatexMap);
    }

    const activeId = this.activeAtomId();
    if (activeId) {
      return this.atomLatexMap.get(activeId) || '';
    }

    return '';
  }

  onSurfaceKeyDown(event: KeyboardEvent): void {
    if (!this.multiline() && event.key === 'Enter') {
      event.preventDefault();
    }
  }

  onSurfacePaste(event: ClipboardEvent): void {
    event.preventDefault();
    const rawPaste = event.clipboardData?.getData('text/plain') || '';
    const htmlPaste = event.clipboardData?.getData('text/html') || '';
    const spiderPayload = extractSpiderMathPayloadFromHtml(htmlPaste);
    const rawEffective = spiderPayload ?? rawPaste;
    if (!rawEffective) return;
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;

    const effectivePaste = this.multiline()
      ? rawEffective.replace(/\r\n?/g, '\n')
      : rawEffective.replace(/[\r\n]+/g, ' ');
    if (!effectivePaste) return;

    const tokens = parseMathTokens(effectivePaste);
    const hasMathTokens = tokens.some(
      (t) => t.type === 'INLINE_MATH' || t.type === 'BLOCK_MATH'
    );
    const visualMathRegex =
      /[\\$^_⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ᵣ½√∫∑△⊥∥⌊⌋⌈⌉\u0304]|P\([^()|]+?(?:\\mid|\|)[^()|]+?\)|lim\([^→()]+→[^()]+\)|\([^/()]+\/[^/()]+\)/;

    if (hasMathTokens || visualMathRegex.test(effectivePaste)) {
      const nodes: VisualEditorNode[] = [];

      if (hasMathTokens) {
        for (const token of tokens) {
          if (token.type === 'TEXT') {
            if (token.raw) {
              const last = nodes[nodes.length - 1];
              if (last && last.kind === 'TEXT') {
                last.text += token.raw;
              } else {
                nodes.push({ kind: 'TEXT', text: token.raw });
              }
            }
            continue;
          }

          const normalizedMath = normalizeForKaTeX(token.raw);
          const parts = decomposeMathExpression(normalizedMath);
          if (parts.length === 0) continue;

          if (parts.length === 1 && parts[0].kind === 'ATOM') {
            nodes.push(parts[0]);
          } else if (parts.length === 1 && parts[0].kind === 'TEXT') {
            if (/[=<>+\-*/]/.test(parts[0].text)) {
              nodes.push({ kind: 'MATH_RUN', children: parts });
            } else {
              const last = nodes[nodes.length - 1];
              if (last && last.kind === 'TEXT') {
                last.text += parts[0].text;
              } else {
                nodes.push(parts[0]);
              }
            }
          } else {
            nodes.push({ kind: 'MATH_RUN', children: parts });
          }
        }
      } else if (
        !/[\u0600-\u06FF]/.test(effectivePaste) &&
        /[\^_⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ᵣ½√∫∑△⊥∥⌊⌋⌈⌉\u0304]|P\([^()|]+?(?:\\mid|\|)[^()|]+?\)|lim\([^→()]+→[^()]+\)|\([^/()]+\/[^/()]+\)/.test(
          effectivePaste
        )
      ) {
        const decomposed = decomposeMathExpression(normalizeForKaTeX(effectivePaste));
        if (decomposed.some((n) => n.kind === 'ATOM')) {
          nodes.push(...decomposed);
        } else {
          for (const t of tokens) {
            if (t.raw) nodes.push({ kind: 'TEXT', text: t.raw });
          }
        }
      } else {
        for (const t of tokens) {
          if (t.raw) nodes.push({ kind: 'TEXT', text: t.raw });
        }
      }

      if (nodes.length > 0) {
        for (const node of nodes) {
          if (node.kind === 'TEXT') {
            this.insertTextWithLineBreaksAtCursor(node.text);
          } else if (node.kind === 'ATOM') {
            const atomEl = createVisualAtomElement(
              node.id,
              node.latex,
              this.atomLatexMap,
              this.activeAtomId()
            );
            this.insertDomNodeAtCursor(atomEl);
          } else if (node.kind === 'MATH_RUN') {
            const runSpan = createMathRunSpan(
              node.children,
              this.atomLatexMap,
              this.activeAtomId()
            );
            this.insertDomNodeAtCursor(runSpan);
          }
        }
        this.emitFromDom();
        this.pasted.emit(this.lastSyncedRawValue ?? effectivePaste);
        return;
      }
    }

    this.insertTextWithLineBreaksAtCursor(effectivePaste);
    this.emitFromDom();
    this.pasted.emit(this.lastSyncedRawValue ?? effectivePaste);
  }

  private insertTextWithLineBreaksAtCursor(text: string): void {
    if (!text) return;
    if (!this.multiline()) {
      this.insertDomNodeAtCursor(document.createTextNode(text));
      return;
    }
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) {
        this.insertDomNodeAtCursor(document.createElement('br'));
      }
      if (line.length > 0) {
        this.insertDomNodeAtCursor(document.createTextNode(line));
      }
    });
  }

  saveCursorSelection(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const range = captureValidCursorRange(surface);
    if (range) {
      this.savedRange = range;
    }
  }

  private insertDomNodeAtCursor(node: Node): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    this.savedRange = insertDomNodeAtSavedRange(surface, node, this.savedRange);
  }

  preventFocusSteal(event: Event): void {
    if (
      typeof PointerEvent !== 'undefined' &&
      event instanceof PointerEvent &&
      event.pointerType === 'touch'
    ) {
      return;
    }
    event.preventDefault();
  }

  triggerMathKeyboard(): void {
    this.editorFocused.emit(this);
    this.keyboardRequested.emit(this);
  }

  // --- IVisualMathEditorTarget Implementation ---

  focus(): void {
    this.surfaceEl()?.nativeElement?.focus();
  }

  getRawValue(): string {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return this.value() ?? '';
    return serializeSurfaceToLatex(surface, this.atomLatexMap);
  }

  setInputMode(mode: 'none' | 'text'): void {
    this.currentInputMode.set(mode);
  }

  insertTextOrSymbol(content: string, cursorOffset = 0): void {
    if (!content) return;
    const cleanVisual = toVisualMath(content);
    const textNode = document.createTextNode(cleanVisual);
    this.insertDomNodeAtCursor(textNode);
    if (cursorOffset < 0 && cleanVisual.length > 0) {
      const targetOffset = Math.max(0, Math.min(cleanVisual.length, cleanVisual.length + cursorOffset));
      const range = document.createRange();
      range.setStart(textNode, targetOffset);
      range.collapse(true);
      this.savedRange = range;
      const sel = typeof window !== 'undefined' ? window.getSelection() : null;
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    this.emitFromDom();
  }

  insertMathAtom(latex: string): void {
    const atomId = nextVisualAtomId();
    const atomEl = createVisualAtomElement(atomId, latex, this.atomLatexMap, this.activeAtomId());
    this.insertDomNodeAtCursor(atomEl);
    this.insertDomNodeAtCursor(document.createTextNode(' '));
    this.activeAtomId.set(null);
    this.emitFromDom();
  }

  updateAtomLatex(atomId: string, latex: string): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const atomEl = surface.querySelector(
      `.vme-math-atom[data-atom-id="${atomId}"]`
    ) as HTMLElement | null;
    if (!atomEl) return;
    this.atomLatexMap.set(atomId, latex);
    atomEl.innerHTML = renderAtomKatexHtml(latex);
    this.emitFromDom();
  }

  deleteAtom(atomId: string): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const atomEl = surface.querySelector(
      `.vme-math-atom[data-atom-id="${atomId}"]`
    ) as HTMLElement | null;
    if (atomEl) {
      const parent = atomEl.parentElement;
      atomEl.remove();
      if (
        parent &&
        parent.classList.contains('vme-math-run') &&
        !parent.textContent?.trim() &&
        !parent.querySelector('.vme-math-atom')
      ) {
        parent.remove();
      }
    }
    this.atomLatexMap.delete(atomId);
    if (this.activeAtomId() === atomId) {
      this.activeAtomId.set(null);
    }
    this.emitFromDom();
  }

  backspace(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const result = executeSmartSurfaceBackspace(surface, this.savedRange);
    this.savedRange = result.nextRange;
    if (result.deletedAtomId !== undefined) {
      this.deleteAtom(result.deletedAtomId);
      return;
    }
    if (result.mutated) {
      this.emitFromDom();
    }
  }

  clear(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (surface) {
      surface.innerHTML = '';
    }
    this.atomLatexMap.clear();
    this.activeAtomId.set(null);
    this.savedRange = null;
    this.lastSyncedRawValue = '';
    this.valueChange.emit('');
  }
}
