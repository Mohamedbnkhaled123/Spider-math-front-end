import {
  Component,
  ChangeDetectionStrategy,
  ViewEncapsulation,
  input,
  output,
  signal,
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
  parseVisualEditorNodes,
  renderAtomKatexHtml,
  nextVisualAtomId,
  VisualEditorNode
} from './visual-math-editor.models';

export interface IVisualAtomEditRequest {
  editor: VisualMathEditorComponent;
  atomId: string;
  latex: string;
}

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

  readonly surfaceEl = viewChild<ElementRef<HTMLDivElement>>('surfaceEl');
  readonly currentInputMode = signal<'none' | 'text'>('text');
  readonly activeAtomId = signal<string | null>(null);

  private readonly atomLatexMap = new Map<string, string>();
  private lastSyncedRawValue: string | null = null;
  private savedRange: Range | null = null;

  get isConnected(): boolean {
    return this.surfaceEl()?.nativeElement?.isConnected ?? false;
  }

  constructor() {
    effect(() => {
      const incoming = this.value() ?? '';
      const surface = this.surfaceEl()?.nativeElement;
      if (!surface) return;
      if (incoming === this.lastSyncedRawValue) return;
      this.renderValueIntoDom(surface, incoming);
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

  private createAtomElement(atomId: string, latex: string): HTMLSpanElement {
    this.atomLatexMap.set(atomId, latex);
    const span = document.createElement('span');
    span.className = 'vme-math-atom';
    span.setAttribute('contenteditable', 'false');
    span.setAttribute('dir', 'ltr');
    span.setAttribute('data-atom-id', atomId);
    span.innerHTML = renderAtomKatexHtml(latex);
    if (this.activeAtomId() === atomId) {
      span.classList.add('is-active');
    }
    return span;
  }

  private renderValueIntoDom(surface: HTMLDivElement, rawValue: string): void {
    this.atomLatexMap.clear();
    surface.innerHTML = '';
    if (!rawValue) return;

    const nodes: VisualEditorNode[] = parseVisualEditorNodes(rawValue);
    for (const node of nodes) {
      if (node.kind === 'TEXT') {
        this.appendTextWithBreaks(surface, node.text);
      } else if (node.kind === 'ATOM') {
        surface.appendChild(this.createAtomElement(node.id, node.latex));
      } else if (node.kind === 'MATH_RUN') {
        const runSpan = document.createElement('span');
        runSpan.className = 'vme-math-run';
        runSpan.setAttribute('dir', 'ltr');
        for (const child of node.children) {
          if (child.kind === 'TEXT') {
            this.appendTextWithBreaks(runSpan, child.text);
          } else {
            runSpan.appendChild(this.createAtomElement(child.id, child.latex));
          }
        }
        surface.appendChild(runSpan);
      }
    }
  }

  private appendTextWithBreaks(container: HTMLElement, text: string): void {
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) {
        container.appendChild(document.createElement('br'));
      }
      if (line.length > 0) {
        container.appendChild(document.createTextNode(line));
      }
    });
  }

  private serializeNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '')
        .replace(/\u00A0/g, ' ')
        .replace(/[\u200B\uFEFF]/g, '');
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;

    if (el.tagName === 'BR') {
      return '\n';
    }

    if (el.classList.contains('vme-math-atom')) {
      const atomId = el.getAttribute('data-atom-id') || '';
      return this.atomLatexMap.get(atomId) || '';
    }

    if (el.classList.contains('vme-math-run')) {
      const pieces: string[] = [];
      el.childNodes.forEach((child) => {
        const part = this.serializeNode(child);
        if (part) pieces.push(part);
      });
      const combined = pieces.join('').trim();
      if (!combined) return '';
      const hasAtom = !!el.querySelector('.vme-math-atom');
      const atomCount = el.querySelectorAll('.vme-math-atom').length;
      if (!hasAtom && !/[\\^_{}=+\-*/<>]/.test(combined)) {
        return combined;
      }
      if (atomCount === 1 && pieces.length === 1) {
        return combined;
      }
      return `$${combined}$`;
    }

    // Standard block elements generated by browser Enter key (<div>, <p>)
    let inner = '';
    el.childNodes.forEach((child) => {
      inner += this.serializeNode(child);
    });
    return inner;
  }

  private serializeDom(surface: HTMLDivElement): string {
    const parts: string[] = [];
    const children = Array.from(surface.childNodes);

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = (child as HTMLElement).tagName;
        if (tag === 'DIV' || tag === 'P') {
          const blockText = this.serializeNode(child);
          if (parts.length > 0) parts.push('\n');
          parts.push(blockText);
          continue;
        }
        // Ignore single trailing browser placeholder <br> at the end
        if (tag === 'BR' && i === children.length - 1) {
          continue;
        }
      }
      const nextChunk = this.serializeNode(child);
      if (nextChunk) {
        // Ensure LaTeX atoms separated by text don't smash without spacing if adjacent \cmds
        const prev = parts[parts.length - 1] || '';
        if (prev.endsWith('}') && nextChunk.startsWith('\\')) {
          parts.push(' ');
        }
        parts.push(nextChunk);
      }
    }

    return parts.join('');
  }

  private emitFromDom(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const raw = this.serializeDom(surface);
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

  onSurfaceKeyDown(event: KeyboardEvent): void {
    if (!this.multiline() && event.key === 'Enter') {
      event.preventDefault();
    }
  }

  onSurfacePaste(event: ClipboardEvent): void {
    event.preventDefault();
    const rawPaste = event.clipboardData?.getData('text/plain') || '';
    if (!rawPaste) return;
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;

    // If pasted text contains LaTeX, parse and insert visually so raw LaTeX never enters DOM
    if (/\\|\$/.test(rawPaste)) {
      const nodes = parseVisualEditorNodes(rawPaste);
      for (const node of nodes) {
        if (node.kind === 'TEXT') {
          this.insertDomNodeAtCursor(document.createTextNode(node.text));
        } else if (node.kind === 'ATOM') {
          this.insertDomNodeAtCursor(this.createAtomElement(node.id, node.latex));
        } else if (node.kind === 'MATH_RUN') {
          const runSpan = document.createElement('span');
          runSpan.className = 'vme-math-run';
          runSpan.setAttribute('dir', 'ltr');
          for (const child of node.children) {
            if (child.kind === 'TEXT') {
              this.appendTextWithBreaks(runSpan, child.text);
            } else {
              runSpan.appendChild(this.createAtomElement(child.id, child.latex));
            }
          }
          this.insertDomNodeAtCursor(runSpan);
        }
      }
      this.emitFromDom();
      return;
    }

    const cleanPlain = toVisualMath(this.multiline() ? rawPaste : rawPaste.replace(/[\r\n]+/g, ' '));
    this.insertDomNodeAtCursor(document.createTextNode(cleanPlain));
    this.emitFromDom();
  }

  saveCursorSelection(): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface || typeof window === 'undefined') return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!surface.contains(range.commonAncestorContainer)) return;
    // Never save selection inside a non-editable KaTeX atom
    const ancestorEl =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? (range.commonAncestorContainer as HTMLElement)
        : range.commonAncestorContainer.parentElement;
    if (ancestorEl?.closest('.vme-math-atom')) return;
    this.savedRange = range.cloneRange();
  }

  private insertDomNodeAtCursor(node: Node): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;

    if (this.savedRange && surface.contains(this.savedRange.commonAncestorContainer)) {
      const range = this.savedRange.cloneRange();
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      this.savedRange = range;
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } else {
      surface.appendChild(node);
      const range = document.createRange();
      range.setStartAfter(node);
      range.collapse(true);
      this.savedRange = range;
    }
  }

  preventFocusSteal(event: Event): void {
    if (typeof PointerEvent !== 'undefined' && event instanceof PointerEvent && event.pointerType === 'touch') {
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
    return this.serializeDom(surface);
  }

  setInputMode(mode: 'none' | 'text'): void {
    this.currentInputMode.set(mode);
  }

  insertTextOrSymbol(content: string): void {
    if (!content) return;
    const cleanVisual = toVisualMath(content);
    const node = document.createTextNode(cleanVisual);
    this.insertDomNodeAtCursor(node);
    this.emitFromDom();
  }

  insertMathAtom(latex: string): void {
    const atomId = nextVisualAtomId();
    const atomEl = this.createAtomElement(atomId, latex);
    this.insertDomNodeAtCursor(atomEl);
    this.insertDomNodeAtCursor(document.createTextNode(' '));
    this.activeAtomId.set(null);
    this.emitFromDom();
  }

  updateAtomLatex(atomId: string, latex: string): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const atomEl = surface.querySelector(`.vme-math-atom[data-atom-id="${atomId}"]`) as HTMLElement | null;
    if (!atomEl) return;
    this.atomLatexMap.set(atomId, latex);
    atomEl.innerHTML = renderAtomKatexHtml(latex);
    this.emitFromDom();
  }

  deleteAtom(atomId: string): void {
    const surface = this.surfaceEl()?.nativeElement;
    if (!surface) return;
    const atomEl = surface.querySelector(`.vme-math-atom[data-atom-id="${atomId}"]`) as HTMLElement | null;
    if (atomEl) {
      const parent = atomEl.parentElement;
      atomEl.remove();
      if (parent && parent.classList.contains('vme-math-run') && !parent.textContent?.trim() && !parent.querySelector('.vme-math-atom')) {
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

    if (this.savedRange && surface.contains(this.savedRange.commonAncestorContainer)) {
      const range = this.savedRange.cloneRange();
      if (!range.collapsed) {
        range.deleteContents();
        this.savedRange = range;
        this.emitFromDom();
        return;
      }

      const container = range.startContainer;
      const offset = range.startOffset;

      if (container.nodeType === Node.TEXT_NODE && offset > 0) {
        const textNode = container as Text;
        textNode.deleteData(offset - 1, 1);
        range.setStart(textNode, offset - 1);
        range.collapse(true);
        this.savedRange = range;
        if (!textNode.textContent) textNode.remove();
        this.emitFromDom();
        return;
      }

      // Check previous sibling before caret
      const prevNode =
        container.nodeType === Node.ELEMENT_NODE && offset > 0
          ? container.childNodes[offset - 1]
          : container.previousSibling;
      if (prevNode) {
        if (prevNode instanceof HTMLElement && prevNode.classList.contains('vme-math-atom')) {
          const atomId = prevNode.getAttribute('data-atom-id') || '';
          this.deleteAtom(atomId);
          return;
        }
        prevNode.parentNode?.removeChild(prevNode);
        this.emitFromDom();
        return;
      }
    }

    // Fallback when no active caret: delete last child / last character
    const last = surface.lastChild;
    if (!last) return;
    if (last instanceof HTMLElement && last.classList.contains('vme-math-atom')) {
      this.deleteAtom(last.getAttribute('data-atom-id') || '');
      return;
    }
    if (last instanceof HTMLElement && last.classList.contains('vme-math-run')) {
      const innerLast = last.lastChild;
      if (innerLast instanceof HTMLElement && innerLast.classList.contains('vme-math-atom')) {
        this.deleteAtom(innerLast.getAttribute('data-atom-id') || '');
        return;
      }
      if (innerLast?.nodeType === Node.TEXT_NODE && (innerLast as Text).length > 0) {
        const t = innerLast as Text;
        t.deleteData(t.length - 1, 1);
        if (!t.length) t.remove();
      } else {
        innerLast?.parentNode?.removeChild(innerLast);
      }
      if (!last.childNodes.length) last.remove();
      this.emitFromDom();
      return;
    }
    if (last.nodeType === Node.TEXT_NODE) {
      const t = last as Text;
      if (t.length > 0) {
        t.deleteData(t.length - 1, 1);
      }
      if (!t.length) t.remove();
      this.emitFromDom();
      return;
    }
    last.parentNode?.removeChild(last);
    this.emitFromDom();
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
