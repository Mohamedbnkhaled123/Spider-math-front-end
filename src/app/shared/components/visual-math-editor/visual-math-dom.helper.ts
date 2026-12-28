import {
  parseVisualEditorNodes,
  renderAtomKatexHtml,
  VisualEditorNode
} from './visual-math-editor.models';
import {
  containsEnglishProse,
  escapeUnescapedSetBracesInLatex
} from '../math-formula/math-formula-braces.util';
import {
  containsArabicProse,
  stripUnicodeBidiControls
} from '../math-formula/math-formula-sanitizer.util';

function stripOuterMathDelimiters(rawLatex: string): string {
  return stripUnicodeBidiControls(rawLatex || '')
    .trim()
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
    .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .replace(/\\?\$/g, '')
    .trim();
}

/**
 * Browser-safe DOM construction, serialization, cursor Range tracking,
 * and smart atom-aware backspace helpers for `VisualMathEditorComponent`.
 */

export function createVisualAtomElement(
  atomId: string,
  latex: string,
  atomLatexMap: Map<string, string>,
  activeAtomId: string | null
): HTMLSpanElement {
  const cleanLatex = stripOuterMathDelimiters(latex);
  atomLatexMap.set(atomId, cleanLatex);
  const span = document.createElement('span');
  span.className = 'vme-math-atom';
  span.setAttribute('contenteditable', 'false');
  span.setAttribute('dir', 'ltr');
  span.setAttribute('data-atom-id', atomId);
  span.innerHTML = renderAtomKatexHtml(cleanLatex);
  if (activeAtomId === atomId) {
    span.classList.add('is-active');
  }
  return span;
}

export function appendTextWithLineBreaks(container: HTMLElement, text: string): void {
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

export function createMathRunSpan(
  children: ReadonlyArray<Extract<VisualEditorNode, { kind: 'TEXT' | 'ATOM' }>>,
  atomLatexMap: Map<string, string>,
  activeAtomId: string | null
): HTMLSpanElement {
  const runSpan = document.createElement('span');
  runSpan.className = 'vme-math-run';
  runSpan.setAttribute('dir', 'ltr');
  for (const child of children) {
    if (child.kind === 'TEXT') {
      appendTextWithLineBreaks(runSpan, child.text);
    } else {
      runSpan.appendChild(createVisualAtomElement(child.id, child.latex, atomLatexMap, activeAtomId));
    }
  }
  return runSpan;
}

export function renderRawValueIntoSurface(
  surface: HTMLDivElement,
  rawValue: string,
  atomLatexMap: Map<string, string>,
  activeAtomId: string | null
): void {
  atomLatexMap.clear();
  surface.innerHTML = '';
  if (!rawValue) return;

  const nodes = parseVisualEditorNodes(rawValue);
  for (const node of nodes) {
    if (node.kind === 'TEXT') {
      appendTextWithLineBreaks(surface, node.text);
    } else if (node.kind === 'ATOM') {
      surface.appendChild(createVisualAtomElement(node.id, node.latex, atomLatexMap, activeAtomId));
    } else if (node.kind === 'MATH_RUN') {
      surface.appendChild(createMathRunSpan(node.children, atomLatexMap, activeAtomId));
    }
  }
}

function serializeNode(node: Node, atomLatexMap: Map<string, string>): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, '');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;

  if (el.tagName === 'BR') return '\n';

  if (el.classList.contains('vme-math-atom')) {
    const atomId = el.getAttribute('data-atom-id') || '';
    return stripUnicodeBidiControls(atomLatexMap.get(atomId) || '');
  }

  if (el.classList.contains('vme-math-run')) {
    const pieces: string[] = [];
    el.childNodes.forEach((child) => {
      const part = serializeNode(child, atomLatexMap);
      if (part) pieces.push(part);
    });
    const combinedRaw = pieces.join('').replace(/\\?\$/g, '');
    const hasAtom = !!el.querySelector('.vme-math-atom');
    const atomCount = el.querySelectorAll('.vme-math-atom').length;

    const wrapMathRunSegment = (segRaw: string): string => {
      const seg = segRaw.replace(/(?<!\\)\\+$/, '').trim();
      if (!seg) return '';
      if (
        !hasAtom &&
        !/[\\^_{}=+\-*/<>∠∡△°±×÷≤≥≠≈∪∩∈∉⊂⊆⊄⊃⊇∅ℝℕℤℚℂ]|[a-zA-Z]/.test(seg) &&
        !/^\([^()]+\s*,\s*[^()]+\)$/.test(seg)
      ) {
        return seg;
      }
      if (atomCount === 1 && pieces.length === 1 && !combinedRaw.includes('\n')) {
        return seg;
      }
      if (
        !seg.includes('\\begin{') &&
        (containsEnglishProse(seg) || containsArabicProse(seg))
      ) {
        return seg;
      }
      return `$${escapeUnescapedSetBracesInLatex(seg)}$`;
    };

    if (combinedRaw.includes('\n') && !combinedRaw.includes('\\begin{')) {
      return combinedRaw
        .split('\n')
        .map((line) => wrapMathRunSegment(line))
        .join('\n');
    }
    return wrapMathRunSegment(combinedRaw);
  }

  let inner = '';
  el.childNodes.forEach((child) => {
    inner += serializeNode(child, atomLatexMap);
  });
  return inner;
}

export function serializeSurfaceToLatex(
  surface: HTMLDivElement,
  atomLatexMap: Map<string, string>
): string {
  const parts: string[] = [];
  const children = Array.from(surface.childNodes);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = (child as HTMLElement).tagName;
      if (tag === 'DIV' || tag === 'P') {
        const blockText = serializeNode(child, atomLatexMap);
        if (parts.length > 0) parts.push('\n');
        parts.push(blockText);
        continue;
      }
      if (tag === 'BR' && i === children.length - 1) {
        continue;
      }
    }
    const nextChunk = serializeNode(child, atomLatexMap);
    if (nextChunk) {
      const prev = parts[parts.length - 1] || '';
      if (prev.endsWith('}') && nextChunk.startsWith('\\')) {
        parts.push(' ');
      }
      parts.push(nextChunk);
    }
  }

  return parts.join('');
}

export function expandRangeToWholeAtoms(range: Range, surface: HTMLDivElement): Range {
  const expanded = range.cloneRange();
  const startEl =
    expanded.startContainer.nodeType === Node.ELEMENT_NODE
      ? (expanded.startContainer as HTMLElement)
      : expanded.startContainer.parentElement;
  const startAtom = startEl?.closest('.vme-math-atom') as HTMLElement | null;
  if (startAtom && surface.contains(startAtom)) {
    expanded.setStartBefore(startAtom);
  }

  const endEl =
    expanded.endContainer.nodeType === Node.ELEMENT_NODE
      ? (expanded.endContainer as HTMLElement)
      : expanded.endContainer.parentElement;
  const endAtom = endEl?.closest('.vme-math-atom') as HTMLElement | null;
  if (endAtom && surface.contains(endAtom)) {
    expanded.setEndAfter(endAtom);
  }

  return expanded;
}

export function serializeRangeToLatex(
  surface: HTMLDivElement,
  range: Range,
  atomLatexMap: Map<string, string>
): string {
  if (range.collapsed) return '';
  const expanded = expandRangeToWholeAtoms(range, surface);
  const fragment = expanded.cloneContents();
  const tempContainer = document.createElement('div');
  tempContainer.appendChild(fragment);
  return serializeSurfaceToLatex(tempContainer, atomLatexMap);
}

export function deleteSelectedRangeCleanly(
  surface: HTMLDivElement,
  range: Range
): Range {
  const expanded = expandRangeToWholeAtoms(range, surface);
  expanded.deleteContents();
  surface.querySelectorAll('.vme-math-run').forEach((run) => {
    if (!run.textContent?.trim() && !run.querySelector('.vme-math-atom')) {
      run.remove();
    }
  });
  expanded.collapse(true);
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(expanded);
  }
  return expanded;
}

export function captureValidCursorRange(surface: HTMLDivElement): Range | null {
  if (typeof window === 'undefined') return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!surface.contains(range.commonAncestorContainer)) return null;

  const ancestorEl =
    range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? (range.commonAncestorContainer as HTMLElement)
      : range.commonAncestorContainer.parentElement;
  if (ancestorEl?.closest('.vme-math-atom')) return null;

  return range.cloneRange();
}

export function insertDomNodeAtSavedRange(
  surface: HTMLDivElement,
  node: Node,
  savedRange: Range | null
): Range {
  if (savedRange && surface.contains(savedRange.commonAncestorContainer)) {
    const range = savedRange.cloneRange();
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return range;
  }

  surface.appendChild(node);
  const range = document.createRange();
  range.setStartAfter(node);
  range.collapse(true);
  return range;
}

export interface IBackspaceResult {
  readonly nextRange: Range | null;
  readonly deletedAtomId?: string;
  readonly mutated: boolean;
}

/**
 * Executes smart caret-aware backspace deletion across text nodes, KaTeX math atoms, and math runs.
 */
export function executeSmartSurfaceBackspace(
  surface: HTMLDivElement,
  savedRange: Range | null
): IBackspaceResult {
  if (savedRange && surface.contains(savedRange.commonAncestorContainer)) {
    const range = savedRange.cloneRange();
    if (!range.collapsed) {
      range.deleteContents();
      return { nextRange: range, mutated: true };
    }

    const container = range.startContainer;
    const offset = range.startOffset;

    if (container.nodeType === Node.TEXT_NODE && offset > 0) {
      const textNode = container as Text;
      textNode.deleteData(offset - 1, 1);
      range.setStart(textNode, offset - 1);
      range.collapse(true);
      if (!textNode.textContent) textNode.remove();
      return { nextRange: range, mutated: true };
    }

    const prevNode =
      container.nodeType === Node.ELEMENT_NODE && offset > 0
        ? container.childNodes[offset - 1]
        : container.previousSibling;
    if (prevNode) {
      if (prevNode instanceof HTMLElement && prevNode.classList.contains('vme-math-atom')) {
        return {
          nextRange: savedRange,
          deletedAtomId: prevNode.getAttribute('data-atom-id') || '',
          mutated: true
        };
      }
      prevNode.parentNode?.removeChild(prevNode);
      return { nextRange: savedRange, mutated: true };
    }
  }

  const last = surface.lastChild;
  if (!last) return { nextRange: savedRange, mutated: false };

  if (last instanceof HTMLElement && last.classList.contains('vme-math-atom')) {
    return {
      nextRange: savedRange,
      deletedAtomId: last.getAttribute('data-atom-id') || '',
      mutated: true
    };
  }

  if (last instanceof HTMLElement && last.classList.contains('vme-math-run')) {
    const innerLast = last.lastChild;
    if (innerLast instanceof HTMLElement && innerLast.classList.contains('vme-math-atom')) {
      return {
        nextRange: savedRange,
        deletedAtomId: innerLast.getAttribute('data-atom-id') || '',
        mutated: true
      };
    }
    if (innerLast?.nodeType === Node.TEXT_NODE && (innerLast as Text).length > 0) {
      const t = innerLast as Text;
      t.deleteData(t.length - 1, 1);
      if (!t.length) t.remove();
    } else {
      innerLast?.parentNode?.removeChild(innerLast);
    }
    if (!last.childNodes.length) last.remove();
    return { nextRange: savedRange, mutated: true };
  }

  if (last.nodeType === Node.TEXT_NODE) {
    const t = last as Text;
    if (t.length > 0) t.deleteData(t.length - 1, 1);
    if (!t.length) t.remove();
    return { nextRange: savedRange, mutated: true };
  }

  last.parentNode?.removeChild(last);
  return { nextRange: savedRange, mutated: true };
}
