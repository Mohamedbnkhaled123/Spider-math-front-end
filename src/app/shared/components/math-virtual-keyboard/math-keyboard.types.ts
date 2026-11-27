import { AppIconName } from '../app-icon/app-icon.component';

/**
 * Spider Math Educational Platform (v2.2)
 * Teacher Virtual Math Keyboard Core Types & Interfaces
 */

export type MathKeyboardCategory = 'BASIC' | 'ALGEBRA' | 'GEOMETRY' | 'CALCULUS';

export type VisualTemplateType =
  | 'FRACTION'
  | 'SQRT'
  | 'NTH_ROOT'
  | 'POWER'
  | 'SUBSCRIPT'
  | 'MATRIX'
  | 'INTEGRAL'
  | 'INDEFINITE_INTEGRAL'
  | 'LIMIT'
  | 'SUMMATION'
  | 'LOG'
  | 'LN'
  | 'ABS'
  | 'PARENS';

export type MatrixBracketStyle = 'bmatrix' | 'pmatrix' | 'vmatrix' | 'Bmatrix';

export interface IVisualMathEditorTarget {
  isConnected?: boolean;
  focus(): void;
  getRawValue(): string;
  insertTextOrSymbol(content: string): void;
  insertMathAtom(latex: string): void;
  updateAtomLatex(atomId: string, latex: string): void;
  deleteAtom(atomId: string): void;
  backspace(): void;
  clear(): void;
  setInputMode(mode: 'none' | 'text'): void;
}

export interface IVisualSlot {
  id: string;
  labelAr: string;
  labelEn: string;
  placeholder: string;
  value: string;
}

export interface IVisualTemplate {
  type: VisualTemplateType;
  titleAr: string;
  titleEn: string;
  slots: IVisualSlot[];
  activeSlotIndex: number;
  matrixRows?: number;
  matrixCols?: number;
  matrixStyle?: MatrixBracketStyle;
}

export interface IParsedMathSymbol {
  id: string;
  type: VisualTemplateType;
  titleAr: string;
  titleEn: string;
  startIndex: number;
  endIndex: number;
  rawLatex: string;
  displayPreview: string;
  template: IVisualTemplate;
}

export interface IMathSymbolKey {
  label: string;
  latex: string;
  cursorOffset?: number;
  ariaLabel?: string;
  category: MathKeyboardCategory;
  templateType?: VisualTemplateType;
}

export interface INumericKey {
  label: string;
  value: string;
  ariaLabel?: string;
}

export interface IMathCategoryTab {
  id: MathKeyboardCategory;
  titleAr: string;
  titleEn: string;
  icon: AppIconName;
}
