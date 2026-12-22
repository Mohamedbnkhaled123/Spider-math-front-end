export type LocalizedDateFormatStyle = 'long' | 'short' | 'medium' | 'monthDay';

const SOURCE_SCHEDULE_TIME_ZONE = 'Africa/Cairo';

const FRIENDLY_TIMEZONE_LABELS: Record<string, { ar: string; en: string }> = {
  'Africa/Cairo': { ar: 'توقيت القاهرة', en: 'Cairo time' },
  'Asia/Riyadh': { ar: 'توقيت السعودية', en: 'Saudi time' },
  'Asia/Dubai': { ar: 'توقيت الإمارات', en: 'UAE time' },
  'Asia/Qatar': { ar: 'توقيت قطر', en: 'Qatar time' },
  'Asia/Kuwait': { ar: 'توقيت الكويت', en: 'Kuwait time' },
  'Asia/Bahrain': { ar: 'توقيت البحرين', en: 'Bahrain time' },
  'Asia/Muscat': { ar: 'توقيت عُمان', en: 'Oman time' },
  'Asia/Amman': { ar: 'توقيت الأردن', en: 'Jordan time' },
  'Asia/Beirut': { ar: 'توقيت لبنان', en: 'Lebanon time' },
  'Asia/Baghdad': { ar: 'توقيت العراق', en: 'Iraq time' },
  'Europe/London': { ar: 'توقيت لندن', en: 'London time' },
  'America/New_York': { ar: 'توقيت نيويورك', en: 'New York time' }
};

/**
 * Safely returns the user's current IANA timezone from the browser (or Africa/Cairo on SSR).
 */
export function getBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof tz === 'string' && tz.trim().length > 0 && tz.trim().length <= 64) {
      return tz.trim();
    }
  } catch {
    // Fallback below
  }
  return SOURCE_SCHEDULE_TIME_ZONE;
}

/**
 * Returns a clean Arabic/English label for the active local timezone (e.g. "توقيت السعودية").
 */
export function getLocalTimeZoneLabel(
  isArabic: boolean,
  timeZone: string = getBrowserTimeZone(),
  date: Date = new Date()
): string {
  const known = FRIENDLY_TIMEZONE_LABELS[timeZone];
  if (known) return isArabic ? known.ar : known.en;

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset'
    }).formatToParts(date);
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (offset) return isArabic ? `توقيت ${offset}` : offset;
  } catch {
    // Fallback below
  }
  const city = timeZone.split('/').pop()?.replace(/_/g, ' ') || timeZone;
  return isArabic ? `توقيت ${city}` : `${city} time`;
}

/**
 * Formats an ISO date string into a localized Arabic (`ar-EG-u-nu-latn` / `ar-EG`)
 * or English (`en-US`) date string. Returns an empty string on invalid input.
 */
export function formatLocalizedDate(
  iso: string | Date | null | undefined,
  isArabic: boolean,
  style: LocalizedDateFormatStyle = 'short'
): string {
  if (!iso) return '';
  const dt = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';

  try {
    if (style === 'medium') {
      return dt.toLocaleDateString(isArabic ? 'ar-EG' : 'en-US', { dateStyle: 'medium' });
    }
    if (style === 'monthDay') {
      return new Intl.DateTimeFormat(isArabic ? 'ar-EG-u-nu-latn' : 'en-US', {
        month: 'short',
        day: 'numeric'
      }).format(dt);
    }
    const locale = isArabic ? 'ar-EG-u-nu-latn' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: style === 'long' ? 'long' : 'short',
      day: 'numeric'
    }).format(dt);
  } catch {
    return '';
  }
}

/**
 * Formats an ISO date-time in the viewer's device local timezone, optionally appending the zone label.
 */
export function formatLocalDateTimeWithZone(
  iso: string | Date | null | undefined,
  isArabic: boolean,
  options?: { includeZone?: boolean; dateStyle?: 'short' | 'medium'; timeStyle?: 'short' }
): string {
  if (!iso) return '';
  const dt = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(dt.getTime())) return typeof iso === 'string' ? iso : '';
  const dateStyle = options?.dateStyle ?? 'short';
  const timeStyle = options?.timeStyle ?? 'short';
  try {
    const formatted = dt.toLocaleString(isArabic ? 'ar-EG' : 'en-US', { dateStyle, timeStyle });
    if (options?.includeZone) {
      return `${formatted} (${getLocalTimeZoneLabel(isArabic, getBrowserTimeZone(), dt)})`;
    }
    return formatted;
  } catch {
    return typeof iso === 'string' ? iso : '';
  }
}

function getTimeZoneOffsetMinutes(timeZone: string, date: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const utcMs = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour'),
      get('minute'),
      get('second')
    );
    return Math.round((utcMs - date.getTime()) / 60000);
  } catch {
    return null;
  }
}

function normalizeArabicDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/**
 * Converts a Cairo-authored class schedule time slot (e.g. "07:00 م - 09:00 م" or "7:00 PM - 9:00 PM")
 * dynamically into the viewer's device timezone. Preserves non-clock text gracefully.
 */
export function convertCairoTimeSlotToLocal(
  timeSlot: string | null | undefined,
  isArabic: boolean,
  targetTimeZone: string = getBrowserTimeZone(),
  referenceDate: Date = new Date()
): { text: string; wasConverted: boolean } {
  const raw = (timeSlot || '').trim();
  if (!raw) return { text: '—', wasConverted: false };

  const sourceOffset = getTimeZoneOffsetMinutes(SOURCE_SCHEDULE_TIME_ZONE, referenceDate);
  const targetOffset = getTimeZoneOffsetMinutes(targetTimeZone, referenceDate);
  if (sourceOffset === null || targetOffset === null) {
    return { text: raw, wasConverted: false };
  }

  const diffMinutes = targetOffset - sourceOffset;
  if (diffMinutes === 0) {
    return { text: raw, wasConverted: false };
  }

  const normalized = normalizeArabicDigits(raw);
  const timeTokenRegex = /(\d{1,2})(?::(\d{2}))?\s*(صباحاً|صباحا|مساءً|مساءا|ص|م|AM|PM|am|pm)/g;
  let matchedAny = false;

  const converted = normalized.replace(
    timeTokenRegex,
    (_full, hourStr: string, minStr: string | undefined, meridiemRaw: string) => {
      let hour = Number(hourStr);
      const minute = minStr ? Number(minStr) : 0;
      if (!Number.isFinite(hour) || hour < 0 || hour > 23 || !Number.isFinite(minute) || minute > 59) {
        return _full;
      }

      const mer = meridiemRaw.toLowerCase();
      const isPm = mer === 'م' || mer === 'مساءً' || mer === 'مساءا' || mer === 'pm';
      const isAm = mer === 'ص' || mer === 'صباحاً' || mer === 'صباحا' || mer === 'am';

      if (isPm && hour < 12) hour += 12;
      if (isAm && hour === 12) hour = 0;

      const totalMinutes = ((hour * 60 + minute + diffMinutes) % 1440 + 1440) % 1440;
      const newHour24 = Math.floor(totalMinutes / 60);
      const newMin = totalMinutes % 60;
      const newIsPm = newHour24 >= 12;
      const newHour12 = newHour24 % 12 === 0 ? 12 : newHour24 % 12;
      const paddedHour = String(newHour12).padStart(2, '0');
      const paddedMin = String(newMin).padStart(2, '0');
      const suffix = isArabic ? (newIsPm ? 'م' : 'ص') : newIsPm ? 'PM' : 'AM';
      matchedAny = true;
      return `${paddedHour}:${paddedMin} ${suffix}`;
    }
  );

  return { text: matchedAny ? converted : raw, wasConverted: matchedAny };
}
