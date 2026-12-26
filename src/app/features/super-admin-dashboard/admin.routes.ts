import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes } from '@angular/router';
import {
  buildAdminNotificationQueryParams,
  resolveAdminNotificationNavigation
} from '../../core/utils/admin-notification-target.util';
import { SuperAdminDashboardComponent } from './super-admin-dashboard.component';

const redirectLegacyAdminSubpath: RedirectFunction = (route) => {
  const router = inject(Router);
  const subPath = route.url.map((s) => s.path).join('/');
  const query = new URLSearchParams();
  for (const key of Object.keys(route.queryParams || {})) {
    const val = route.queryParams[key];
    if (typeof val === 'string' && val.trim()) {
      query.set(key, val.trim());
    }
  }
  const fullActionUrl = `/admin/${subPath}${query.toString() ? `?${query.toString()}` : ''}`;
  const target = resolveAdminNotificationNavigation({ actionUrl: fullActionUrl });
  if (target) {
    return router.createUrlTree(['/admin'], {
      queryParams: buildAdminNotificationQueryParams(target, false)
    });
  }
  return router.createUrlTree(['/admin']);
};

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: SuperAdminDashboardComponent
  },
  {
    path: '**',
    redirectTo: redirectLegacyAdminSubpath
  }
];
