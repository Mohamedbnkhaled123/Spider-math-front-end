import { Component, ChangeDetectionStrategy, computed, effect, input, signal } from '@angular/core';
import { APP_ICON_CORE_REGISTRY, type AppIconDefinition } from './app-icon-core.registry';

const EMPTY_ICON_DEF: AppIconDefinition = {};
const loadedExtendedIcons = signal<Partial<Record<AppIconName, AppIconDefinition>> | null>(null);
let extendedIconsPromise: Promise<Partial<Record<AppIconName, AppIconDefinition>>> | null = null;

export function loadExtendedIcons(): Promise<Partial<Record<AppIconName, AppIconDefinition>>> {
  const cached = loadedExtendedIcons();
  if (cached) {
    return Promise.resolve(cached);
  }
  if (!extendedIconsPromise) {
    extendedIconsPromise = import('./app-icon-extended.registry')
      .then((m) => {
        loadedExtendedIcons.set(m.APP_ICON_EXTENDED_REGISTRY);
        return m.APP_ICON_EXTENDED_REGISTRY;
      })
      .catch((err) => {
        extendedIconsPromise = null;
        throw err;
      });
  }
  return extendedIconsPromise;
}

export type AppIconName =
  | 'globe'
  | 'sun'
  | 'moon'
  | 'lock'
  | 'unlock'
  | 'refresh'
  | 'book-open'
  | 'message-circle'
  | 'home'
  | 'target'
  | 'landmark'
  | 'palmtree'
  | 'graduation-cap'
  | 'sparkles'
  | 'check'
  | 'log-out'
  | 'clock'
  | 'shield'
  | 'award'
  | 'alert-circle'
  | 'phone'
  | 'user'
  | 'map-pin'
  | 'calendar'
  | 'file-text'
  | 'check-circle'
  | 'x'
  | 'chevron-right'
  | 'chevron-left'
  | 'chevron-down'
  | 'chevron-up'
  | 'play'
  | 'pause'
  | 'play-circle'
  | 'star'
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up'
  | 'arrow-down'
  | 'calculator'
  | 'grid'
  | 'minus'
  | 'minimize'
  | 'maximize'
  | 'plus'
  | 'loader'
  | 'camera'
  | 'image'
  | 'upload-cloud'
  | 'trash'
  | 'rotate-cw'
  | 'rotate-ccw'
  | 'copy'
  | 'external-link'
  | 'activity'
  | 'user-plus'
  | 'video'
  | 'hash'
  | 'bell'
  | 'menu'
  | 'whatsapp'
  | 'mail'
  | 'log-in'
  | 'edit'
  | 'alert-triangle'
  | 'settings'
  | 'eye'
  | 'eye-off'
  | 'crown'
  | 'sliders'
  | 'filter'
  | 'facebook'
  | 'youtube'
  | 'telegram'
  | 'send'
  | 'volume'
  | 'volume-2'
  | 'volume-x'
  | 'printer'
  | 'search'
  | 'trending-up'
  | 'trending-down'
  | 'bar-chart-2'
  | 'share-2'
  | 'download'
  | 'users';

@Component({
  selector: 'app-icon',
  standalone: true,
  imports: [],
  templateUrl: './app-icon.component.html',
  styleUrl: './app-icon.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppIconComponent {
  readonly name = input.required<AppIconName>();
  readonly size = input<number>(20);
  readonly className = input<string>('');
  readonly strokeWidth = input<number>(2);
  readonly fill = input<string>('none');
  constructor() {
    effect(() => {
      const iconName = this.name();
      if (!APP_ICON_CORE_REGISTRY[iconName as keyof typeof APP_ICON_CORE_REGISTRY] && !loadedExtendedIcons()) {
        void loadExtendedIcons().catch(() => undefined);
      }
    });
  }

  readonly iconDef = computed<AppIconDefinition>(() => {
    const iconName = this.name();
    const core = APP_ICON_CORE_REGISTRY[iconName as keyof typeof APP_ICON_CORE_REGISTRY];
    if (core) {
      return core;
    }
    const extended = loadedExtendedIcons();
    if (extended) {
      return extended[iconName] ?? EMPTY_ICON_DEF;
    }
    return EMPTY_ICON_DEF;
  });
}
