export interface RoleRouteSubject {
  role?: string | null;
  account_lock_status?: string | null;
}

export interface RoleRouteAuthReader {
  readonly isAuthenticated: () => boolean;
  readonly isStudent: () => boolean;
  readonly isParent: () => boolean;
  readonly isSuperAdmin: () => boolean;
  readonly isPendingDeviceApproval: () => boolean;
}

/**
 * Resolves the canonical home route for an authenticated user based on role & device lock status.
 */
export function resolveAuthenticatedHomeRoute(authService: RoleRouteAuthReader): string | null {
  if (!authService.isAuthenticated()) return null;
  if (authService.isStudent()) {
    return authService.isPendingDeviceApproval() ? '/pending-device-approval' : '/student';
  }
  if (authService.isParent()) return '/parent';
  if (authService.isSuperAdmin()) return '/admin';
  return null;
}

/**
 * Resolves the dashboard link for a user object (used in navigation bars & footers).
 */
export function resolveRoleHomePath(user: RoleRouteSubject | null | undefined): string {
  if (!user) return '/';
  if (user.role === 'STUDENT') {
    return user.account_lock_status === 'PENDING_DEVICE_APPROVAL' ? '/pending-device-approval' : '/student';
  }
  if (user.role === 'PARENT') return '/parent';
  if (user.role === 'SUPER_ADMIN') return '/admin';
  return '/';
}
