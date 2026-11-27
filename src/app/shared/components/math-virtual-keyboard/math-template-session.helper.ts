import {
  IVisualMathEditorTarget,
  IVisualSlot,
  IVisualTemplate,
  MatrixBracketStyle
} from './math-keyboard.types';

/**
 * Pure immutable state transformation helpers for active visual math templates
 * plus native HTMLInputElement/HTMLTextAreaElement DOM target helpers.
 */

export type MathKeyboardTarget =
  | HTMLInputElement
  | HTMLTextAreaElement
  | IVisualMathEditorTarget;

export function isVisualMathEditorTarget(el: unknown): el is IVisualMathEditorTarget {
  return !!el && typeof (el as IVisualMathEditorTarget).insertMathAtom === 'function';
}

export function selectTemplateSlot(tmpl: IVisualTemplate, index: number): IVisualTemplate | null {
  if (index < 0 || index >= tmpl.slots.length) return null;
  return { ...tmpl, activeSlotIndex: index };
}

export function updateTemplateSlotValue(
  tmpl: IVisualTemplate,
  index: number,
  value: string
): IVisualTemplate | null {
  if (index < 0 || index >= tmpl.slots.length) return null;
  const updatedSlots = tmpl.slots.map((s, i) => (i === index ? { ...s, value } : s));
  return { ...tmpl, slots: updatedSlots };
}

export function updateMatrixTemplateStyle(
  tmpl: IVisualTemplate,
  style: MatrixBracketStyle
): IVisualTemplate | null {
  if (tmpl.type !== 'MATRIX') return null;
  return { ...tmpl, matrixStyle: style };
}

export function resizeMatrixTemplate(
  tmpl: IVisualTemplate,
  deltaRows: number,
  deltaCols: number
): IVisualTemplate | null {
  if (tmpl.type !== 'MATRIX') return null;

  const oldRows = tmpl.matrixRows || 2;
  const oldCols = tmpl.matrixCols || 2;
  const nextRows = Math.max(1, Math.min(5, oldRows + deltaRows));
  const nextCols = Math.max(1, Math.min(5, oldCols + deltaCols));
  if (nextRows === oldRows && nextCols === oldCols) return null;

  const newSlots: IVisualSlot[] = [];
  for (let r = 0; r < nextRows; r++) {
    for (let c = 0; c < nextCols; c++) {
      const existing = r < oldRows && c < oldCols ? tmpl.slots[r * oldCols + c] : null;
      newSlots.push({
        id: `r${r}_c${c}`,
        labelAr: `${r + 1},${c + 1}`,
        labelEn: `${r + 1},${c + 1}`,
        placeholder: '0',
        value: existing?.value ?? ''
      });
    }
  }

  return {
    ...tmpl,
    matrixRows: nextRows,
    matrixCols: nextCols,
    slots: newSlots,
    activeSlotIndex: Math.min(tmpl.activeSlotIndex, newSlots.length - 1)
  };
}

export function restoreTargetNativeInputMode(el: MathKeyboardTarget | null): void {
  if (!el) return;
  if (isVisualMathEditorTarget(el)) {
    el.setInputMode('text');
  } else {
    el.removeAttribute('inputmode');
    el.removeAttribute('readonly');
  }
}

export function suppressTargetNativeInputMode(el: MathKeyboardTarget): void {
  if (isVisualMathEditorTarget(el)) {
    el.setInputMode('none');
  } else {
    el.setAttribute('inputmode', 'none');
    el.removeAttribute('readonly');
  }
}

export function bindNativeInputListeners(
  el: HTMLInputElement | HTMLTextAreaElement,
  onSync: (value: string, cursorPos: number) => void
): () => void {
  const handleInput = () => onSync(el.value, el.selectionStart ?? el.value.length);
  const handleCursorSync = () => onSync(el.value, el.selectionStart ?? el.value.length);

  el.addEventListener('input', handleInput);
  el.addEventListener('click', handleCursorSync);
  el.addEventListener('keyup', handleCursorSync);
  el.addEventListener('select', handleCursorSync);

  return () => {
    el.removeAttribute('inputmode');
    el.removeAttribute('readonly');
    el.removeEventListener('input', handleInput);
    el.removeEventListener('click', handleCursorSync);
    el.removeEventListener('keyup', handleCursorSync);
    el.removeEventListener('select', handleCursorSync);
  };
}

export function computeInsertedNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  insertedText: string,
  cursorOffset = 0
): { nextValue: string; nextCursorPos: number } {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const nextValue = el.value.slice(0, start) + insertedText + el.value.slice(end);
  return { nextValue, nextCursorPos: start + insertedText.length + cursorOffset };
}

export function commitNativeInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
  cursorPos: number
): { syncedValue: string; syncedCursorPos: number } {
  const safePos = Math.max(0, Math.min(cursorPos, nextValue.length));
  el.value = nextValue;
  el.setSelectionRange(safePos, safePos);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (el.value !== nextValue) {
    return { syncedValue: el.value, syncedCursorPos: el.selectionStart ?? el.value.length };
  }
  return { syncedValue: nextValue, syncedCursorPos: safePos };
}

export function computeBackspacedNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement
): { nextValue: string; nextCursorPos: number } | null {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  if (start !== end) {
    return {
      nextValue: el.value.slice(0, start) + el.value.slice(end),
      nextCursorPos: start
    };
  }
  if (start === 0) return null;
  return {
    nextValue: el.value.slice(0, start - 1) + el.value.slice(start),
    nextCursorPos: start - 1
  };
}
