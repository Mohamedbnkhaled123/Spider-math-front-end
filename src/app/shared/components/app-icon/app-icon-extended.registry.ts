import type { AppIconName } from './app-icon.component';
import type { AppIconDefinition } from './app-icon-core.registry';
import { APP_ICON_UI_REGISTRY } from './app-icon-ui.registry';
import { APP_ICON_DOMAIN_REGISTRY } from './app-icon-domain.registry';

export const APP_ICON_EXTENDED_REGISTRY: Partial<Record<AppIconName, AppIconDefinition>> = {
  ...APP_ICON_UI_REGISTRY,
  ...APP_ICON_DOMAIN_REGISTRY
};
