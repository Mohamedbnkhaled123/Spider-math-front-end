import type { AppIconName } from './app-icon.component';
import {
  APP_ICON_CORE_REGISTRY,
  type AppIconPath,
  type AppIconCircle,
  type AppIconRect,
  type AppIconLine,
  type AppIconDefinition
} from './app-icon-core.registry';
import { APP_ICON_UI_REGISTRY } from './app-icon-ui.registry';
import { APP_ICON_DOMAIN_REGISTRY } from './app-icon-domain.registry';

export type { AppIconPath, AppIconCircle, AppIconRect, AppIconLine, AppIconDefinition };
export { APP_ICON_CORE_REGISTRY };

export const APP_ICON_REGISTRY: Record<AppIconName, AppIconDefinition> = {
  ...APP_ICON_CORE_REGISTRY,
  ...APP_ICON_UI_REGISTRY,
  ...APP_ICON_DOMAIN_REGISTRY
};
