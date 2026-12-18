import {
  Component,
  ChangeDetectionStrategy,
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

@Component({
  selector: 'app-phone-dial-input',
  standalone: true,
  imports: [CommonModule, FormsModule, ClickOutsideDirective, AppIconComponent],
  templateUrl: './phone-dial-input.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PhoneDialInputComponent {
  readonly langService = inject(LangService);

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

  private readonly allGroups: CountryGroup[] = getAvailableCountryGroups();

  readonly filteredGroups = computed<CountryGroup[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.allGroups;
    const cleanQ = q.replace(/^\+/, '');
    return this.allGroups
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

  toggleDropdown(): void {
    if (this.disabled() || this.readonly()) return;
    this.isDropdownOpen.update((open) => !open);
    if (!this.isDropdownOpen()) {
      this.searchQuery.set('');
    }
  }

  closeDropdown(): void {
    this.isDropdownOpen.set(false);
    this.searchQuery.set('');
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
}
