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

export interface IUnitSubscriptionWhatsAppParams {
  unitTitle: string;
  curriculumLabel?: string | null;
  gradeLabel?: string | null;
  termLabel?: string | null;
  studentName?: string | null;
  studentCode?: string | null;
  isArabic?: boolean;
}

/**
 * Constructs a clear pre-filled WhatsApp message specifying Unit title, Curriculum,
 * Grade level, and logged-in Student Name/Code (R5).
 */
export function buildUnitSubscriptionWhatsAppMessage(
  params: IUnitSubscriptionWhatsAppParams
): string {
  const isArabic = params.isArabic !== false;
  const unitTitle = (params.unitTitle || '').trim() || (isArabic ? 'وحدة دراسية' : 'Course Unit');
  const curriculum = (params.curriculumLabel || '').trim();
  const grade = (params.gradeLabel || '').trim();
  const term = (params.termLabel || '').trim();
  const studentName = (params.studentName || '').trim();
  const studentCode = (params.studentCode || '').trim();

  if (isArabic) {
    const lines: string[] = ['مرحباً باشمهندسة هبة عبدالوهاب،'];
    if (studentName || studentCode) {
      const codeSuffix = studentCode ? ` (كود الطالب: ${studentCode})` : '';
      lines.push(`أنا الطالب: ${studentName || 'طالب جديد'}${codeSuffix}.`);
    }
    lines.push(`أرغب في الاشتراك وتفعيل وحدة: "${unitTitle}"`);
    if (curriculum) lines.push(`المنهج: ${curriculum}`);
    if (grade) lines.push(`الصف الدراسي: ${grade}${term ? ` - ${term}` : ''}`);
    lines.push('يرجى تزويدي بتفاصيل التفعيل وطريقة السداد.');
    return lines.join('\n');
  }

  const lines: string[] = ['Hello Eng. Heba Abdelwahab,'];
  if (studentName || studentCode) {
    const codeSuffix = studentCode ? ` (Code: ${studentCode})` : '';
    lines.push(`Student: ${studentName || 'New Student'}${codeSuffix}.`);
  }
  lines.push(`I would like to subscribe to unit: "${unitTitle}"`);
  if (curriculum) lines.push(`Curriculum: ${curriculum}`);
  if (grade) lines.push(`Grade: ${grade}${term ? ` - ${term}` : ''}`);
  lines.push('Please share activation and payment details.');
  return lines.join('\n');
}

export function buildUnitSubscriptionWhatsAppLink(
  rawPhone: string | null | undefined,
  params: IUnitSubscriptionWhatsAppParams,
  fallbackPhone: string = DEFAULT_SUPPORT_WHATSAPP_NUMBER
): string {
  const message = buildUnitSubscriptionWhatsAppMessage(params);
  return buildWhatsAppLink(rawPhone, message, fallbackPhone);
}
