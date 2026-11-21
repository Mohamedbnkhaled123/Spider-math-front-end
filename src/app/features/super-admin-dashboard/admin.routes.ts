import { Routes } from '@angular/router';
import { SuperAdminDashboardComponent } from './super-admin-dashboard.component';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: SuperAdminDashboardComponent
  },
  {
    path: '**',
    redirectTo: ''
  }
];
