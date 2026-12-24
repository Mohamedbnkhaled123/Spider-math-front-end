import {
  AcademicTermCode,
  CurriculumCode,
  curriculumHasTerms,
  detectInternationalDivisionForGrade
} from '../../../core/constants/curriculum-tree.constant';
import {
  ensureGoogleGsiScriptLoaded,
  SPIDER_GOOGLE_CLIENT_ID
} from '../../../core/auth/google-gsi.util';
import {
  IPendingPlacementResult,
  buildPlacementResultReturnUrl
} from '../../../core/utils/pending-placement.util';
import { isSafeInternalPath, sanitizeInternalPath } from '../../../core/utils/safe-redirect.util';
import { IPlacementLoginInitState, IntlDivisionCode } from './login-page.models';

const GULF_COUNTRY_CODES = ['SA', 'QA', 'AE', 'KW'];
const INTL_DIVISION_CODES: IntlDivisionCode[] = ['AMERICAN_CURRICULUM', 'BRITISH_CURRICULUM'];

export function resolvePlacementLoginInitState(
  qp: Record<string, any>,
  pending: IPendingPlacementResult | null
): IPlacementLoginInitState {
  const fromPlacement =
    qp['from'] === 'placement-test' ||
    (isSafeInternalPath(qp['returnUrl']) && qp['returnUrl'].includes('/placement-test')) ||
    Boolean(pending);

  if (!fromPlacement) {
    return {
      isFromPlacementTest: false,
      attemptId: null,
      forceSignupMode: false
    };
  }

  const curriculum = (qp['curriculum'] || pending?.curriculum) as CurriculumCode | undefined;
  const gradeLevel = qp['gradeLevel'] || pending?.gradeLevel || undefined;
  const rawTerm = (qp['term'] || pending?.academicTerm) as AcademicTermCode | undefined;
  const academicTerm =
    curriculum && !curriculumHasTerms(curriculum, gradeLevel) ? undefined : rawTerm;
  const rawCountry = qp['countryCode'] || pending?.countryCode;
  const rawDivision = qp['divisionCode'] || pending?.divisionCode;

  let country: string | undefined;
  let intlDivision: IntlDivisionCode | undefined;

  if (curriculum === 'GULF') {
    country = rawCountry && GULF_COUNTRY_CODES.includes(rawCountry) ? rawCountry : 'SA';
  } else if (curriculum === 'INTERNATIONAL') {
    if (rawDivision && INTL_DIVISION_CODES.includes(rawDivision as IntlDivisionCode)) {
      intlDivision = rawDivision as IntlDivisionCode;
    } else if (gradeLevel) {
      intlDivision = detectInternationalDivisionForGrade(gradeLevel);
    }
  }

  return {
    isFromPlacementTest: true,
    attemptId: qp['attemptId'] || pending?.attemptId || null,
    curriculum,
    country,
    intlDivision,
    gradeLevel,
    academicTerm,
    forceSignupMode: qp['mode'] === 'signup'
  };
}

export function isDevicePendingApprovalError(err: any): boolean {
  return (
    err?.status === 423 ||
    err?.error?.errorCode === 'DEVICE_PENDING_APPROVAL_423' ||
    err?.error?.error?.code === 'DEVICE_PENDING_APPROVAL_423'
  );
}

export function syncLocalStudentAvatar(rawCode: string, serverAvatar?: string): string | undefined {
  const normalizedCode = rawCode.trim().toUpperCase();
  let savedLocalAvatar: string | null = null;
  if (typeof localStorage !== 'undefined' && normalizedCode) {
    try {
      savedLocalAvatar = localStorage.getItem('spider_avatar_' + normalizedCode);
    } catch {}
  }
  const resolvedAvatar = serverAvatar || savedLocalAvatar || undefined;
  if (resolvedAvatar && typeof localStorage !== 'undefined' && normalizedCode) {
    try {
      localStorage.setItem('spider_avatar_' + normalizedCode, resolvedAvatar);
    } catch {}
  }
  return resolvedAvatar;
}

/**
 * Extracts clean, human-friendly Arabic error messages from HTTP error responses
 * and prevents exposing raw syntax parser tokens or HTML doctype leaks.
 */
export function extractAuthErrorMessage(err: any, fallback: string): string {
  const rawMsg = err?.error?.error?.message || err?.error?.message;
  if (typeof rawMsg === 'string') {
    const lower = rawMsg.toLowerCase();
    if (
      rawMsg.includes('Unexpected token') ||
      rawMsg.includes('DOCTYPE') ||
      rawMsg.includes('JSON') ||
      rawMsg.includes('is not valid') ||
      lower.includes('econnrefused') ||
      lower.includes('gateway') ||
      lower.includes('proxy') ||
      rawMsg.includes('5000') ||
      rawMsg.includes('4200') ||
      rawMsg.includes('الباك إند') ||
      rawMsg.includes('السيرفر الخلفي') ||
      rawMsg.includes('المنفذ') ||
      rawMsg.includes('خادم المنصة')
    ) {
      return 'تعذر الاتصال. أعد المحاولة.';
    }
    return rawMsg;
  }
  if (err?.status === 0) {
    return 'تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة.';
  }
  if (err?.status === 502 || err?.status === 503 || err?.status === 504) {
    return 'تعذر الاتصال. أعد المحاولة.';
  }
  return fallback;
}

export function buildCompleteProfileQueryParams(params: {
  fullName: string;
  isFromPlacementTest: boolean;
  attemptId: string | null;
  curriculum: CurriculumCode;
  gradeLevel: string;
  academicTerm: AcademicTermCode | null;
  targetReturnUrl: string;
}): Record<string, string> {
  const includeTerm =
    curriculumHasTerms(params.curriculum, params.gradeLevel) && Boolean(params.academicTerm);
  return {
    fullName: params.fullName,
    ...(params.isFromPlacementTest ? { from: 'placement-test' } : {}),
    ...(params.attemptId ? { attemptId: params.attemptId } : {}),
    ...(params.isFromPlacementTest
      ? {
          curriculum: params.curriculum,
          gradeLevel: params.gradeLevel,
          ...(includeTerm ? { academicTerm: params.academicTerm! } : {})
        }
      : {}),
    ...(params.targetReturnUrl !== '/student' ? { returnUrl: params.targetReturnUrl } : {})
  };
}

export function resolveRoleMismatchAction(
  qp: Record<string, any>,
  currentUrl: string
):
  | { action: 'admin_stop'; errorMessage?: string }
  | { action: 'parent_tab' }
  | { action: 'none' } {
  if (qp['roleMismatch'] !== 'true' && !qp['role']) {
    return { action: 'none' };
  }
  if (qp['requiredRole']?.includes('SUPER_ADMIN') || qp['role'] === 'ADMIN') {
    return {
      action: 'admin_stop',
      errorMessage: qp['roleMismatch'] === 'true' ? 'غير مصرح كإدارة.' : undefined
    };
  }
  if (qp['role'] === 'PARENT' || currentUrl.includes('parent')) {
    return { action: 'parent_tab' };
  }
  return { action: 'none' };
}

export async function requestGoogleOAuthAccessToken(
  onAccessToken: (accessToken: string) => void,
  onError: (message: string) => void
): Promise<void> {
  if (typeof window === 'undefined') return;
  const win = window as any;
  if (typeof win.google === 'undefined' || !win.google?.accounts?.oauth2) {
    const isLoaded = await ensureGoogleGsiScriptLoaded();
    if (!isLoaded || !win.google?.accounts?.oauth2) {
      onError('تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة.');
      return;
    }
  }

  try {
    const client = win.google.accounts.oauth2.initTokenClient({
      client_id: SPIDER_GOOGLE_CLIENT_ID,
      scope: 'email profile openid',
      prompt: 'select_account',
      callback: (response: any) => {
        if (response?.error) {
          console.error('Google OAuth token client error:', response);
          if (response.error !== 'popup_closed_by_user') {
            const isOriginError =
              response.error === 'origin_mismatch' || String(response.error).includes('origin');
            onError(
              isOriginError
                ? 'تعذر الدخول عبر Google. استخدم كود الطالب.'
                : 'تعذر الاتصال بـ Google. أعد المحاولة.'
            );
          }
          return;
        }
        if (response?.access_token) {
          onAccessToken(response.access_token);
        }
      }
    });

    client.requestAccessToken({ prompt: 'select_account' });
  } catch (err: any) {
    console.error('Failed to trigger Google OAuth popup:', err);
    onError('تعذر فتح Google: ' + (err?.message || ''));
  }
}

export function validatePinSetupFields(params: {
  pin: string;
  confirmPin: string;
  labelAr: string;
  requirePhone?: boolean;
  phone?: string;
}): string | null {
  if (params.pin.length < 6) {
    return `${params.labelAr} يجب أن لا يقل عن 6 أحرف أو أرقام.`;
  }
  if (params.pin !== params.confirmPin) {
    return `تأكيد ${params.labelAr} غير متطابق.`;
  }
  if (params.requirePhone && !(params.phone || '').trim()) {
    return 'أدخل رقم هاتف الطالب المسجل لتأكيد هويتك.';
  }
  return null;
}

export function resolveStudentPostAuthUrl(params: {
  returnUrl?: string | null;
  isFromPlacementTest: boolean;
  placementAttemptId?: string | null;
  pendingAttemptId?: string | null;
}): string {
  const defaultUrl =
    params.isFromPlacementTest || params.pendingAttemptId
      ? buildPlacementResultReturnUrl(params.placementAttemptId || params.pendingAttemptId || null)
      : '/student';
  return sanitizeInternalPath(params.returnUrl, defaultUrl);
}
