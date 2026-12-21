import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  input,
  model,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ClickOutsideDirective } from '../../directives/click-outside.directive';
import { AppIconComponent } from '../app-icon/app-icon.component';
import {
  CountryGroup,
  CountryOption,
  getAvailableCountryGroups,
  getDialCodeByCountry,
  getFlagUrlByCountry,
  getPhonePlaceholderByCountry
} from '../../../core/utils/phone-validator.util';

export interface IDialDropdownStyle {
  readonly top?: string;
  readonly bottom?: string;
  readonly left: string;
  readonly width: string;
  readonly maxListHeight: string;
}

@Component({
  selector: 'app-phone-dial-input',
  standalone: true,
  imports: [CommonModule, FormsModule, ClickOutsideDirective, AppIconComponent],
  templateUrl: './phone-dial-input.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PhoneDialInputComponent implements OnDestroy {
  readonly langService = inject(LangService);
  private readonly ngZone = inject(NgZone);
  private scrollListenerAttached = false;

  @ViewChild('triggerBtn', { read: ElementRef })
  private triggerBtnRef?: ElementRef<HTMLButtonElement>;

  @ViewChild('controlRow', { read: ElementRef })
  private controlRowRef?: ElementRef<HTMLDivElement>;

  readonly phone = model<string>('');
  readonly countryCode = model<string>('EG');

  readonly inputId = input<string>('phoneDialInput');
  readonly inputName = input<string>('phone');
  readonly customPlaceholder = input<string>('');
  readonly accentTone = input<'primary' | 'secondary'>('primary');
  readonly disabled = input<boolean>(false);
  readonly readonly = input<boolean>(false);
  readonly showLockIcon = input<boolean>(false);
  readonly lockTitle = input<string>('');

  readonly phoneChanged = output<string>();
  readonly countryChanged = output<string>();
  readonly inputClicked = output<void>();

  readonly isDropdownOpen = signal<boolean>(false);
  readonly searchQuery = signal<string>('');
  readonly dropdownPosition = signal<IDialDropdownStyle | null>(null);

  private allGroups: CountryGroup[] | null = null;

  private getGroups(): CountryGroup[] {
    if (!this.allGroups) {
      this.allGroups = getAvailableCountryGroups();
    }
    return this.allGroups;
  }

  readonly filteredGroups = computed<CountryGroup[]>(() => {
    if (!this.isDropdownOpen()) return [];
    const groups = this.getGroups();
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return groups;
    const cleanQ = q.replace(/^\+/, '');
    return groups
      .map((group) => ({
        ...group,
        countries: group.countries.filter(
          (c) =>
            c.shortNameAr.toLowerCase().includes(q) ||
            c.shortNameEn.toLowerCase().includes(q) ||
            c.code.toLowerCase().includes(q) ||
            c.dialCode.includes(q) ||
            c.dialCode.replace('+', '').includes(cleanQ)
        )
      }))
      .filter((group) => group.countries.length > 0);
  });

  readonly activeDialCode = computed<string>(() =>
    getDialCodeByCountry(this.countryCode())
  );

  readonly activeFlagUrl = computed<string>(() =>
    getFlagUrlByCountry(this.countryCode())
  );

  readonly resolvedPlaceholder = computed<string>(() =>
    this.customPlaceholder() || getPhonePlaceholderByCountry(this.countryCode())
  );

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.isDropdownOpen()) {
      this.recomputeDropdownPosition();
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.isDropdownOpen()) {
      this.recomputeDropdownPosition();
    }
  }

  toggleDropdown(): void {
    if (this.disabled() || this.readonly()) return;
    const nextOpen = !this.isDropdownOpen();
    if (nextOpen) {
      this.recomputeDropdownPosition();
      this.isDropdownOpen.set(true);
      this.attachCaptureScrollListener();
    } else {
      this.closeDropdown();
    }
  }

  closeDropdown(): void {
    this.isDropdownOpen.set(false);
    this.searchQuery.set('');
    this.detachCaptureScrollListener();
  }

  ngOnDestroy(): void {
    this.detachCaptureScrollListener();
  }

  private readonly onCaptureScroll = (event: Event): void => {
    if (!this.isDropdownOpen()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('[data-testid="country-dial-dropdown"]')) return;
    this.ngZone.run(() => this.recomputeDropdownPosition());
  };

  private attachCaptureScrollListener(): void {
    if (this.scrollListenerAttached || typeof document === 'undefined') return;
    document.addEventListener('scroll', this.onCaptureScroll, { capture: true, passive: true });
    this.scrollListenerAttached = true;
  }

  private detachCaptureScrollListener(): void {
    if (!this.scrollListenerAttached || typeof document === 'undefined') return;
    document.removeEventListener('scroll', this.onCaptureScroll, { capture: true });
    this.scrollListenerAttached = false;
  }

  selectCountry(option: CountryOption): void {
    this.countryCode.set(option.code);
    this.countryChanged.emit(option.code);
    this.closeDropdown();
  }

  onPhoneInput(nextPhone: string): void {
    this.phone.set(nextPhone);
    this.phoneChanged.emit(nextPhone);
  }

  private recomputeDropdownPosition(): void {
    if (typeof window === 'undefined') {
      this.dropdownPosition.set(null);
      return;
    }

    const rowEl = this.controlRowRef?.nativeElement || this.triggerBtnRef?.nativeElement;
    if (!rowEl) return;

    const rect = rowEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const width = Math.min(320, Math.max(240, vw - margin * 2));

    // Align smoothly inside viewport so it never clips off the right or left edge
    const preferRightAlign = rect.left + width > vw - margin;
    const idealLeft = preferRightAlign ? rect.right - width : rect.left;
    const clampedLeft = Math.max(margin, Math.min(idealLeft, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - 76;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;

    const availableHeight = Math.max(150, (openUpward ? spaceAbove : spaceBelow) - 60);
    const maxListHeight = `${Math.min(256, availableHeight)}px`;

    this.dropdownPosition.set({
      left: `${Math.round(clampedLeft)}px`,
      width: `${Math.round(width)}px`,
      maxListHeight,
      ...(openUpward
        ? { bottom: `${Math.round(vh - rect.top + 6)}px` }
        : { top: `${Math.round(rect.bottom + 6)}px` })
    });
  }
}
