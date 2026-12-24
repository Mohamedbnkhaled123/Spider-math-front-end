import { IUserDto, UserRole } from './auth.service';
import { curriculumHasTerms } from '../constants/curriculum-tree.constant';

export interface IAuthUserMapOptions {
  readonly defaultRole?: UserRole;
  readonly defaultCountry?: string;
  readonly defaultTotalXp?: number;
  readonly forceActiveSubscription?: boolean;
  readonly fallbackAvatarUrl?: string;
}

/**
 * Maps any backend auth response user payload (snake_case or camelCase) into
 * the canonical frontend `IUserDto` contract with dual `avatar_url`/`avatarUrl` fields.
 */
export function mapRawAuthUserToDto(raw: any, options: IAuthUserMapOptions = {}): IUserDto {
  const u = raw ?? {};
  const resolvedAvatar = u.avatar_url || u.avatarUrl || options.fallbackAvatarUrl || undefined;
  const resolvedSubscription =
    options.forceActiveSubscription !== undefined
      ? options.forceActiveSubscription
      : Boolean(u.has_active_subscription ?? u.hasActiveSubscription);

  return {
    _id: String(u._id || u.id || ''),
    student_ha_code:
      u.student_ha_code || u.studentHaCode || u.studentCode || u.student_code || undefined,
    full_name: String(u.full_name || u.fullName || ''),
    email: String(u.email || ''),
    phone: u.phone || undefined,
    parent_phone: u.parent_phone || u.parentPhone || undefined,
    country: u.country || options.defaultCountry || undefined,
    avatar_url: resolvedAvatar,
    avatarUrl: resolvedAvatar,
    role: (u.role || options.defaultRole || 'STUDENT') as UserRole,
    curriculum: u.curriculum || undefined,
    grade_level: u.grade_level || u.gradeLevel || undefined,
    academic_term: curriculumHasTerms(u.curriculum, u.grade_level || u.gradeLevel)
      ? u.academic_term || u.academicTerm || undefined
      : undefined,
    governorate: u.governorate || undefined,
    total_xp: u.total_xp ?? u.totalXp ?? options.defaultTotalXp ?? 0,
    has_active_subscription: resolvedSubscription,
    account_lock_status: u.account_lock_status || u.accountLockStatus || undefined,
    approved_devices_count: u.approved_devices_count ?? u.approvedDevicesCount ?? undefined
  };
}
