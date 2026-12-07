import { Routes } from '@angular/router';
import { DashboardPage } from './pages/dashboard';
import { ApplicationsPage } from './pages/applications';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', component: DashboardPage, title: 'Dashboard | Job Tracker' },
  { path: 'applications', component: ApplicationsPage, title: 'Applications | Job Tracker' },
  { path: '**', redirectTo: 'dashboard' },
];
