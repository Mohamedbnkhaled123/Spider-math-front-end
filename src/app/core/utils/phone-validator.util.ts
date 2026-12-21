import {
  CountryCode,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString
} from 'libphonenumber-js';

/**
 * Pinned top-5 priority countries in exact product order:
 * Egypt, Saudi Arabia, Qatar, UAE, Kuwait.
 */
export const PRIORITY_COUNTRY_CODES = ['EG', 'SA', 'QA', 'AE', 'KW'] as const;
export type PriorityCountryCode = (typeof PRIORITY_COUNTRY_CODES)[number];
export type SupportedCountry = CountryCode | 'OTHER';

const EXCLUDED_COUNTRY_CODES = new Set<string>(['IL']);

export interface CountryOption {
  readonly code: CountryCode;
  readonly shortNameAr: string;
  readonly shortNameEn: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly dialCode: string;
  readonly flagUrl: string;
}

export interface CountryGroup {
  readonly id: 'PRIORITY' | 'ALL';
  readonly labelAr: string;
  readonly labelEn: string;
  readonly countries: readonly CountryOption[];
}

const PRIORITY_FALLBACK_LABELS: Record<PriorityCountryCode, { ar: string; en: string }> = {
  EG: { ar: 'مصر', en: 'Egypt' },
  SA: { ar: 'السعودية', en: 'Saudi Arabia' },
  QA: { ar: 'قطر', en: 'Qatar' },
  AE: { ar: 'الإمارات', en: 'United Arab Emirates' },
  KW: { ar: 'الكويت', en: 'Kuwait' }
};

const ALL_ISO_COUNTRIES: readonly CountryCode[] = getCountries().filter(
  (code) => !EXCLUDED_COUNTRY_CODES.has(code)
);
const ALL_ISO_COUNTRIES_SET = new Set<string>(ALL_ISO_COUNTRIES);

function createDisplayNames(locale: 'ar' | 'en'): Intl.DisplayNames | null {
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      return new Intl.DisplayNames([locale], { type: 'region' });
    }
  } catch {
    // Fallback below if Intl.DisplayNames is unavailable
  }
  return null;
}

function resolveCountryLabel(
  code: CountryCode,
  locale: 'ar' | 'en',
  displayNames: Intl.DisplayNames | null
): string {
  const priority = PRIORITY_FALLBACK_LABELS[code as PriorityCountryCode];
  if (priority) {
    return locale === 'ar' ? priority.ar : priority.en;
  }
  try {
    const resolved = displayNames?.of(code);
    if (resolved && resolved !== code) {
      return resolved;
    }
  } catch {
    // Fallback to ISO code
  }
  return code;
}

export function getFlagUrlByCountry(code: string = 'EG'): string {
  const upper = (code || 'EG').toUpperCase();
  const safeCode = isIsoCountryCode(upper) ? upper.toLowerCase() : 'eg';
  return `/assets/flags/${safeCode}.svg`;
}

function buildCountryGroups(): readonly CountryGroup[] {
  const arNames = createDisplayNames('ar');
  const enNames = createDisplayNames('en');
  const prioritySet = new Set<string>(PRIORITY_COUNTRY_CODES);

  const toOption = (code: CountryCode): CountryOption => {
    const dialCode = `+${getCountryCallingCode(code)}`;
    const shortNameAr = resolveCountryLabel(code, 'ar', arNames);
    const shortNameEn = resolveCountryLabel(code, 'en', enNames);
    return {
      code,
      shortNameAr,
      shortNameEn,
      nameAr: `${shortNameAr} (${dialCode})`,
      nameEn: `${shortNameEn} (${dialCode})`,
      dialCode,
      flagUrl: `/assets/flags/${code.toLowerCase()}.svg`
    };
  };

  const priorityCountries = PRIORITY_COUNTRY_CODES
    .filter((code) => ALL_ISO_COUNTRIES_SET.has(code))
    .map((code) => toOption(code));

  const otherCountries = ALL_ISO_COUNTRIES
    .filter((code) => !prioritySet.has(code))
    .map((code) => toOption(code))
    .sort((a, b) => a.shortNameEn.localeCompare(b.shortNameEn, 'en'));

  return [
    {
      id: 'PRIORITY',
      labelAr: 'الدول الأكثر استخداماً',
      labelEn: 'Top Countries',
      countries: priorityCountries
    },
    {
      id: 'ALL',
      labelAr: 'جميع دول العالم',
      labelEn: 'All Countries',
      countries: otherCountries
    }
  ];
}

let cachedCountryGroups: readonly CountryGroup[] | null = null;

function getOrBuildCountryGroups(): readonly CountryGroup[] {
  if (!cachedCountryGroups) {
    cachedCountryGroups = buildCountryGroups();
  }
  return cachedCountryGroups;
}

export function isIsoCountryCode(code?: string | null): code is CountryCode {
  if (!code) return false;
  const upper = code.toUpperCase();
  return !EXCLUDED_COUNTRY_CODES.has(upper) && ALL_ISO_COUNTRIES_SET.has(upper);
}

/**
 * Returns all world country groups with EG, SA, QA, AE, KW pinned first (excluding IL).
 * Built lazily on first call so initial auth page load avoids eager Intl.DisplayNames work.
 */
export function getAvailableCountryGroups(): CountryGroup[] {
  return getOrBuildCountryGroups().map((group) => ({ ...group, countries: [...group.countries] }));
}

export function getDialCodeByCountry(country: string = 'EG'): string {
  const upper = (country || 'EG').toUpperCase();
  if (isIsoCountryCode(upper)) {
    return `+${getCountryCallingCode(upper)}`;
  }
  return '+20';
}

/**
 * Detects the ISO country code from an existing phone string (e.g. "+966501234567" -> "SA"),
 * falling back to the provided default country.
 */
export function detectCountryFromPhone(rawPhone?: string | null, fallbackCountry: string = 'EG'): string {
  const clean = (rawPhone || '').replace(/[\s\-\(\)\.]/g, '');
  if (clean.startsWith('+') || clean.startsWith('00')) {
    const normalized = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;
    const parsed = parsePhoneNumberFromString(normalized);
    if (parsed?.country && isIsoCountryCode(parsed.country)) {
      return parsed.country;
    }
  }
  const upperFallback = (fallbackCountry || 'EG').toUpperCase();
  return isIsoCountryCode(upperFallback) ? upperFallback : 'EG';
}

/**
 * Strips a leading country dial prefix when pre-filling a phone input that already has
 * its own country flag selector attached, avoiding duplicate "+20 +20..." display.
 */
export function stripDialCodeForInput(rawPhone: string, country: string = 'EG'): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  const clean = trimmed.replace(/[\s\-\(\)\.]/g, '');
  const upper = (country || 'EG').toUpperCase();
  if (!isIsoCountryCode(upper)) return trimmed;
  const dial = getCountryCallingCode(upper);
  if (clean.startsWith(`+${dial}`)) return clean.slice(dial.length + 1);
  if (clean.startsWith(`00${dial}`)) return clean.slice(dial.length + 2);
  return trimmed;
}

/**
 * Combines a local or international phone input with the selected country's dial code.
 * Leaves numbers that already begin with '+' or '00' intact.
 */
export function combinePhoneWithDialCode(rawPhone: string, country: string = 'EG'): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  const clean = trimmed.replace(/[\s\-\(\)\.]/g, '');
  if (clean.startsWith('+')) return clean;
  if (clean.startsWith('00')) return `+${clean.slice(2)}`;

  const upper = (country || 'EG').toUpperCase();
  if (isIsoCountryCode(upper)) {
    const parsed = parsePhoneNumberFromString(clean, upper);
    if (parsed?.number) {
      return parsed.number;
    }
    const dial = getCountryCallingCode(upper);
    const stripped = clean.startsWith(dial) ? clean.slice(dial.length) : clean.replace(/^0+/, '');
    return `+${dial}${stripped}`;
  }
  return clean;
}

export interface PhoneValidationResult {
  isValid: boolean;
  messageAr: string;
  messageEn: string;
}

function validateByCountryCode(clean: string, upperCountry: string): PhoneValidationResult {
  switch (upperCountry) {
    case 'EG': {
      const egRegex = /^(\+20|0020|20)?0?1[0125]\d{8}$/;
      if (!egRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'رقم الهاتف غير صالح لجمهورية مصر العربية. يجب أن يتكون من 11 رقماً ويبدأ بـ (010 أو 011 أو 012 أو 015).',
          messageEn: 'Invalid Egyptian phone number. Must be 11 digits starting with (010, 011, 012, or 015).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }

    case 'SA': {
      const saRegex = /^(\+966|00966|966)?0?5\d{8}$/;
      if (!saRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'رقم الهاتف غير صالح للمملكة العربية السعودية. يجب أن يتكون من 10 أرقام ويبدأ بـ (05) أو (+9665).',
          messageEn: 'Invalid Saudi phone number. Must be 10 digits starting with (05) or (+9665).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }

    case 'AE': {
      const aeRegex = /^(\+971|00971|971)?0?5[024568]\d{7}$/;
      if (!aeRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'رقم الهاتف غير صالح لدولة الإمارات. يجب أن يتكون من 10 أرقام ويبدأ بـ (050، 052، 054، 055، 056، 058).',
          messageEn: 'Invalid UAE phone number. Must be 10 digits starting with (050, 052, 054, 055, 056, 058).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }

    case 'KW': {
      const kwRegex = /^(\+965|00965|965)?[569]\d{7}$/;
      if (!kwRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'رقم الهاتف غير صالح لدولة الكويت. يجب أن يتكون من 8 أرقام ويبدأ بـ (5، 6، 9) أو (+965).',
          messageEn: 'Invalid Kuwaiti phone number. Must be 8 digits starting with (5, 6, 9) or (+965).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }

    case 'QA': {
      const qaRegex = /^(\+974|00974|974)?[3567]\d{7}$/;
      if (!qaRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'رقم الهاتف غير صالح لدولة قطر. يجب أن يتكون من 8 أرقام ويبدأ بـ (3، 5، 6، 7) أو (+974).',
          messageEn: 'Invalid Qatari phone number. Must be 8 digits starting with (3, 5, 6, 7) or (+974).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }

    default: {
      if (isIsoCountryCode(upperCountry)) {
        const normalizedInput = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;
        const parsed = parsePhoneNumberFromString(normalizedInput, upperCountry);
        if (parsed && (parsed.isValid() || parsed.isPossible())) {
          return { isValid: true, messageAr: '', messageEn: '' };
        }
        const dialCode = `+${getCountryCallingCode(upperCountry)}`;
        return {
          isValid: false,
          messageAr: `يرجى إدخال رقم هاتف صحيح مطابق لمفتاح الدولة (${dialCode}).`,
          messageEn: `Please enter a valid phone number for country code (${dialCode}).`
        };
      }

      const intlRegex = /^(\+)?\d{8,15}$/;
      if (!intlRegex.test(clean)) {
        return {
          isValid: false,
          messageAr: 'يرجى إدخال رقم هاتف دولي صحيح يتراوح بين 8 و 15 رقماً مع رمز الدولة.',
          messageEn: 'Please enter a valid international phone number (8 to 15 digits with country code).'
        };
      }
      return { isValid: true, messageAr: '', messageEn: '' };
    }
  }
}

/**
 * Validates a phone number against its selected country code (or embedded + international code).
 */
export function validatePhoneNumber(phone: string, country: string = 'EG'): PhoneValidationResult {
  if (!phone || typeof phone !== 'string' || !phone.trim()) {
    return {
      isValid: false,
      messageAr: 'يرجى إدخال رقم الهاتف.',
      messageEn: 'Phone number is required.'
    };
  }

  const clean = phone.replace(/[\s\-\(\)\.]/g, '');
  const upperFallback = (country || 'EG').toUpperCase();
  if (EXCLUDED_COUNTRY_CODES.has(upperFallback)) {
    return {
      isValid: false,
      messageAr: 'مفتاح الدولة المحدد غير مدعوم.',
      messageEn: 'Selected country code is not supported.'
    };
  }

  if (clean.startsWith('+') || clean.startsWith('00')) {
    const normalizedInput = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;
    const detected = parsePhoneNumberFromString(normalizedInput);
    if (detected?.country) {
      if (EXCLUDED_COUNTRY_CODES.has(detected.country)) {
        return {
          isValid: false,
          messageAr: 'مفتاح الدولة المدخل غير مدعوم.',
          messageEn: 'Country dial code is not supported.'
        };
      }
      return validateByCountryCode(normalizedInput, detected.country);
    }
  }

  return validateByCountryCode(clean, upperFallback);
}

/**
 * Normalizes a phone number to E.164 digits (without '+') so numbers from different countries
 * are compared accurately without false collisions.
 */
export function normalizePhoneForComparison(phone: string, country: string = 'EG'): string {
  if (!phone || typeof phone !== 'string') return '';
  let clean = phone.replace(/[\s\-\(\)\.]/g, '');
  const upperCountry = (country || 'EG').toUpperCase();

  const normalizedInput = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;
  if (normalizedInput.startsWith('+')) {
    const intlParsed = parsePhoneNumberFromString(normalizedInput);
    if (intlParsed?.number) {
      return intlParsed.number.replace(/^\+/, '');
    }
  }

  if (isIsoCountryCode(upperCountry)) {
    const parsed = parsePhoneNumberFromString(normalizedInput, upperCountry);
    if (parsed?.number) {
      return parsed.number.replace(/^\+/, '');
    }
    const dial = getCountryCallingCode(upperCountry);
    clean = clean.replace(new RegExp(`^(\\+${dial}|00${dial}|${dial})`), '');
    return `${dial}${clean.replace(/^0+/, '')}`;
  }

  clean = clean.replace(/^\+/, '');
  clean = clean.replace(/^0+/, '');
  return clean;
}

/**
 * Returns true if student phone and parent phone are identical after normalization.
 */
export function arePhoneNumbersIdentical(
  studentPhone: string,
  parentPhone: string,
  studentCountry: string = 'EG',
  parentCountry?: string
): boolean {
  const normStudent = normalizePhoneForComparison(studentPhone, studentCountry);
  const normParent = normalizePhoneForComparison(parentPhone, parentCountry || studentCountry);
  return Boolean(normStudent && normParent && normStudent === normParent);
}

/**
 * Provides an example local phone placeholder based on country.
 */
export function getPhonePlaceholderByCountry(country: string = 'EG'): string {
  const upper = (country || 'EG').toUpperCase();
  switch (upper) {
    case 'EG':
      return '01012345678';
    case 'SA':
      return '0501234567';
    case 'QA':
      return '31234567';
    case 'AE':
      return '0501234567';
    case 'KW':
      return '51234567';
    default:
      return '555 123 456';
  }
}
