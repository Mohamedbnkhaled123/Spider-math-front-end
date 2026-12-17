import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  model,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  CountryGroup,
  getAvailableCountryGroups,
  getDialCodeByCountry,
  getPhonePlaceholderByCountry
} from '../../../core/utils/phone-validator.util';

@Component({
  selector: 'app-phone-dial-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './phone-dial-input.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PhoneDialInputComponent {
  readonly langService = inject(LangService);

  readonly phone = model<string>('');
  readonly countryCode = model<string>('EG');

  readonly curriculum = input<string | null>(null);
  readonly inputId = input<string>('phoneDialInput');
  readonly inputName = input<string>('phone');
  readonly customPlaceholder = input<string>('');
  readonly accentTone = input<'primary' | 'secondary'>('primary');
  readonly disabled = input<boolean>(false);

  readonly phoneChanged = output<string>();
  readonly countryChanged = output<string>();

  readonly countryGroups = computed<CountryGroup[]>(() =>
    getAvailableCountryGroups(this.curriculum())
  );

  readonly activeDialCode = computed<string>(() =>
    getDialCodeByCountry(this.countryCode()) || '+20'
  );

  readonly resolvedPlaceholder = computed<string>(() =>
    this.customPlaceholder() || getPhonePlaceholderByCountry(this.countryCode())
  );

  onCountrySelect(nextCountry: string): void {
    this.countryCode.set(nextCountry);
    this.countryChanged.emit(nextCountry);
  }

  onPhoneInput(nextPhone: string): void {
    this.phone.set(nextPhone);
    this.phoneChanged.emit(nextPhone);
  }
}
