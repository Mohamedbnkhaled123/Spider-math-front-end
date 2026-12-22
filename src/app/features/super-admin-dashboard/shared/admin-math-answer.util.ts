/**
 * Spider Math Educational Platform
 * Shared Super-Admin Math Answer Matching, MCQ Sanitization & Student Record Filtering Utilities.
 */

const EASTERN_TO_WESTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9'
};

export function normalizeDigits(str: string): string {
  if (!str) return '';
  return str.replace(/[٠-٩۰-۹]/g, (digit) => EASTERN_TO_WESTERN_DIGITS[digit] || digit);
}

export function normalizeTextAnswer(str: string): string {
  if (!str) return '';
  let res = normalizeDigits(str.trim());
  res = res.replace(/[\u064B-\u065F\u0670]/g, '');
  res = res.replace(/\u0640/g, '');
  res = res.replace(/[أإآٱ]/g, 'ا');
  res = res.replace(/ة/g, 'ه');
  res = res.replace(/ى/g, 'ي');
  res = res.toLowerCase();
  res = res.replace(/\s*([+\-*/=^<>()\[\],])\s*/g, '$1');
  return res.replace(/\s+/g, ' ').trim();
}

export function parseMathNumericValue(str: string): number | null {
  if (!str) return null;
  const cleaned = normalizeDigits(str.trim()).replace(/\s+/g, '');
  if (!cleaned) return null;
  let normalizedDec = cleaned;
  if (/^-?\d+,\d+$/.test(normalizedDec)) {
    normalizedDec = normalizedDec.replace(',', '.');
  }
  const fractionMatch = normalizedDec.match(/^(-?\d+)\/(\d+)$/);
  if (fractionMatch) {
    const num = parseFloat(fractionMatch[1]);
    const den = parseFloat(fractionMatch[2]);
    if (den !== 0) return num / den;
  }
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(normalizedDec)) {
    const val = Number(normalizedDec);
    if (!Number.isNaN(val) && Number.isFinite(val)) return val;
  }
  return null;
}

export function isTextAnswerMatch(studentAns: string, acceptedAns: string): boolean {
  if (!studentAns || !acceptedAns) return false;
  const normS = normalizeTextAnswer(studentAns);
  const normA = normalizeTextAnswer(acceptedAns);
  if (normS === normA) return true;

  const studentNum = parseMathNumericValue(studentAns);
  const acceptedNum = parseMathNumericValue(acceptedAns);
  if (studentNum !== null && acceptedNum !== null && Math.abs(studentNum - acceptedNum) < 1e-6) {
    return true;
  }
  return false;
}

export function sanitizeMcqOptionsForSave(
  rawOptions: string[] | undefined,
  rawCorrectIndex: number | undefined,
  isArabic = true,
  rawOptionImageUrls?: Array<string | null>
): { options: string[]; optionImageUrls?: (string | null)[]; correctIndex: number } {
  const rawList = rawOptions || [];
  const rawImgs = rawOptionImageUrls || [];
  const slotCount = Math.max(rawList.length, rawImgs.length);
  const trimmedAll = Array.from({ length: slotCount }, (_, i) => (rawList[i] || '').trim());
  const cleanedImgsAll = Array.from({ length: slotCount }, (_, i) => {
    const u = (rawImgs[i] || '').trim();
    return u || null;
  });
  const rawSelectedText =
    typeof rawCorrectIndex === 'number' && rawCorrectIndex >= 0 && rawCorrectIndex < trimmedAll.length
      ? trimmedAll[rawCorrectIndex]
      : '';

  const seen = new Set<string>();
  const uniqueOptions: string[] = [];
  const uniqueImages: (string | null)[] = [];
  let resolvedCorrectIndex = -1;

  for (let i = 0; i < trimmedAll.length; i++) {
    const opt = trimmedAll[i];
    const img = cleanedImgsAll[i];
    if (!opt && !img) continue;
    let candidate = opt;
    let suffix = 2;
    let key = `${candidate}||${img || ''}`;
    while (seen.has(key)) {
      candidate = opt ? `${opt} (${suffix++})` : (isArabic ? `الخيار ${suffix++}` : `Option ${suffix++}`);
      key = `${candidate}||${img || ''}`;
    }
    seen.add(key);
    if (i === rawCorrectIndex) {
      resolvedCorrectIndex = uniqueOptions.length;
    }
    uniqueOptions.push(candidate);
    uniqueImages.push(img);
  }

  let padIdx = 1;
  while (uniqueOptions.length < 2) {
    let fallback = isArabic ? `الخيار ${padIdx}` : `Option ${padIdx}`;
    padIdx++;
    while (seen.has(`${fallback}||`)) {
      fallback = isArabic ? `الخيار ${padIdx++}` : `Option ${padIdx++}`;
    }
    seen.add(`${fallback}||`);
    uniqueOptions.push(fallback);
    uniqueImages.push(null);
  }

  if (resolvedCorrectIndex === -1) {
    const textMatchIdx = rawSelectedText ? uniqueOptions.indexOf(rawSelectedText) : -1;
    resolvedCorrectIndex =
      textMatchIdx !== -1
        ? textMatchIdx
        : Math.min(uniqueOptions.length - 1, Math.max(0, Number(rawCorrectIndex ?? 0)));
  }

  return {
    options: uniqueOptions,
    ...(uniqueImages.some(Boolean) ? { optionImageUrls: uniqueImages } : {}),
    correctIndex: resolvedCorrectIndex
  };
}

export interface AdminFilterableUserRecord {
  role?: string | null;
  email?: string | null;
  full_name?: string | null;
  fullName?: string | null;
  name?: string | null;
}

/**
 * Excludes Super-Admin / Admin / Teacher accounts from student/parent management tables.
 */
export function isNonAdminStudentRecord(user: AdminFilterableUserRecord | null | undefined): boolean {
  if (!user) return false;
  const role = (user.role || 'STUDENT').toUpperCase();
  const isAdminOrTeacher = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'TEACHER';
  const email = (user.email || '').toLowerCase();
  const isAdminEmail = email.includes('admin@') || email.includes('teacher@');
  const displayName = user.full_name || user.fullName || user.name || '';
  const isTeacherOrAdminName =
    displayName.includes('هبة عبد الوهاب') || displayName.includes('مدير النظام');
  return !isAdminOrTeacher && !isAdminEmail && !isTeacherOrAdminName;
}
