import { CanActivateFn, Router } from '@angular/router';
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthService } from '../auth/auth.service';
import { resolveAuthenticatedHomeRoute } from '../utils/role-route.util';

/**
 * Functional Guard for the root path ('').
 * When an authenticated user visits the root URL (http://localhost:4200/):
 * - If STUDENT: redirects automatically to their home dashboard ('/student').
 * - If PARENT: redirects to ('/parent').
 * - If SUPER_ADMIN: redirects to ('/admin').
 * Guests (unauthenticated visitors) proceed to the public landing page.
 */
export const rootRedirectGuard: CanActivateFn = (route) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  // Allow authenticated users to view public landing page when explicitly requested
  if (
    route.queryParamMap.get('view') === 'public' ||
    route.queryParamMap.has('preview') ||
    route.queryParamMap.has('public')
  ) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  const homeRoute = resolveAuthenticatedHomeRoute(authService);
  if (homeRoute) {
    return router.createUrlTree([homeRoute]);
  }

  return true;
};
