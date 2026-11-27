/**
 * Pure WhatsApp deep-link builder and phone sanitizer.
 * Centralizes the platform fallback support number (`201000000001`) and
 * Egyptian local-to-international prefix normalization (`01xxxxxxxxx` -> `201xxxxxxxxx`).
 */

export const DEFAULT_SUPPORT_WHATSAPP_NUMBER = '201000000001';

/**
 * Strips non-digits and normalizes 11-digit Egyptian mobile numbers starting with `0`
 * to international `20...` format. Falls back to `fallbackPhone` when empty.
 */
export function normalizeWhatsAppPhone(
  rawPhone?: string | null,
  fallbackPhone: string = DEFAULT_SUPPORT_WHATSAPP_NUMBER
): string {
  let digits = (rawPhone ?? '').replace(/[^0-9]/g, '');
  if (!digits) {
    digits = (fallbackPhone ?? DEFAULT_SUPPORT_WHATSAPP_NUMBER).replace(/[^0-9]/g, '') || DEFAULT_SUPPORT_WHATSAPP_NUMBER;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `2${digits}`;
  }
  return digits;
}

/**
 * Builds a `https://wa.me/<digits>` URL with optional URL-encoded prefilled message.
 */
export function buildWhatsAppLink(
  rawPhone?: string | null,
  message?: string | null,
  fallbackPhone: string = DEFAULT_SUPPORT_WHATSAPP_NUMBER
): string {
  const phone = normalizeWhatsAppPhone(rawPhone, fallbackPhone);
  const trimmedMsg = message?.trim();
  if (!trimmedMsg) {
    return `https://wa.me/${phone}`;
  }
  return `https://wa.me/${phone}?text=${encodeURIComponent(trimmedMsg)}`;
}
