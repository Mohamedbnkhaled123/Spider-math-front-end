import type { AppIconName } from './app-icon.component';
import { APP_ICON_UI_REGISTRY } from './app-icon-ui.registry';
import { APP_ICON_DOMAIN_REGISTRY } from './app-icon-domain.registry';

export interface AppIconPath {
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
}

export interface AppIconCircle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

export interface AppIconRect {
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly rx?: number;
  readonly ry?: number;
}

export interface AppIconLine {
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
}

export interface AppIconDefinition {
  readonly paths?: ReadonlyArray<AppIconPath>;
  readonly circles?: ReadonlyArray<AppIconCircle>;
  readonly rects?: ReadonlyArray<AppIconRect>;
  readonly lines?: ReadonlyArray<AppIconLine>;
  readonly polylines?: ReadonlyArray<string>;
  readonly polygons?: ReadonlyArray<string>;
}

export const APP_ICON_REGISTRY: Record<AppIconName, AppIconDefinition> = {
  ...APP_ICON_UI_REGISTRY,
  ...APP_ICON_DOMAIN_REGISTRY
};
