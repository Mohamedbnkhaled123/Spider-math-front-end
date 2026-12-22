export type LocalizedDateFormatStyle = 'long' | 'short' | 'medium' | 'monthDay';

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
