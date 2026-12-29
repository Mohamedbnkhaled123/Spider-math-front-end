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
  | 'LIMIT_RIGHT'
  | 'LIMIT_LEFT'
  | 'SUMMATION'
  | 'LOG'
  | 'LOG_BASE'
  | 'LN'
  | 'ABS'
  | 'PARENS'
  | 'PERMUTATION'
  | 'COMBINATION'
  | 'BINOMIAL'
  | 'FLOOR'
  | 'CEIL'
  | 'VECTOR'
  | 'SEGMENT'
  | 'RAY'
  | 'ANGLE_HAT'
  | 'MEAN_BAR'
  | 'COND_PROB';

export type MatrixBracketStyle = 'bmatrix' | 'pmatrix' | 'vmatrix' | 'Bmatrix';

export interface IVisualMathEditorTarget {
  isConnected?: boolean;
  focus(): void;
  getRawValue(): string;
  insertTextOrSymbol(content: string, cursorOffset?: number): void;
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
  /** Optional KaTeX markup rendered crisply on the keycap */
  displayLatex?: string;
  /** Spans 2 columns in the symbol grid so wider notations never clip */
  wide?: boolean;
  /** Uses slightly tighter KaTeX font sizing for stacked notations (e.g. binomial, 2nd derivative) */
  compact?: boolean;
  /** Inserts directly as a clickable KaTeX atom in VisualMathEditor without forcing a template dialog */
  insertAsAtom?: boolean;
  /** Optional starting slot index when opening a visual template (e.g., focus exponent slot directly) */
  initialSlotIndex?: number;
  cursorOffset?: number;
  ariaLabel?: string;
  titleAr?: string;
  titleEn?: string;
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
