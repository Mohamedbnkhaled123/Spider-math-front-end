/**
 * Spider Math Educational Platform (v2.2)
 * Phase 12: Graphing Calculator Modal Models & Strict Desmos Engine Contract
 */

import { CalculatorType } from '@core/models';

export type { CalculatorType };

export interface CalculatorConfig {
  type: CalculatorType;
  titleAr: string;
  titleEn: string;
  embedUrl: string;
  isSupported: boolean;
  features: string[];
}

export interface CalculatorPreset {
  labelAr: string;
  labelEn: string;
  latex: string;
}

export interface CalculatorCoordinates {
  x: number;
  y: number;
}
