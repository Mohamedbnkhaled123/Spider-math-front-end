import { Component, ChangeDetectionStrategy, computed, input } from '@angular/core';
import { APP_ICON_REGISTRY } from './app-icon.registry';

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
  | 'volume-x';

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
  readonly iconDef = computed(() => APP_ICON_REGISTRY[this.name()]);
}
