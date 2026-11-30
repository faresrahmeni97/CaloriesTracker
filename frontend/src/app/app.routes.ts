import { Routes } from '@angular/router';
import { appGuard, guestGuard, onboardingGuard } from './core/auth/guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    data: { mode: 'login' },
    title: 'Connexion · Calories',
    loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    data: { mode: 'register' },
    title: 'Inscription · Calories',
    loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage),
  },
  {
    path: 'onboarding',
    canActivate: [onboardingGuard],
    title: 'Objectifs · Calories',
    loadComponent: () => import('./features/onboarding/onboarding').then(m => m.Onboarding),
  },
  {
    path: '',
    canActivate: [appGuard],
    loadComponent: () => import('./features/shell/shell').then(m => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'summary' },
      { path: 'summary', title: 'Résumé · Calories', loadComponent: () => import('./features/summary/summary').then(m => m.Summary) },
      { path: 'trends', title: 'Tendances · Calories', loadComponent: () => import('./features/trends/trends').then(m => m.Trends) },
      { path: 'awards', title: 'Trophées · Calories', loadComponent: () => import('./features/awards/awards').then(m => m.Awards) },
      { path: 'journal', title: 'Journal · Calories', loadComponent: () => import('./features/history/history').then(m => m.History) },
      { path: 'profile', title: 'Profil · Calories', loadComponent: () => import('./features/profile/profile').then(m => m.Profile) },
    ],
  },
  { path: '**', redirectTo: '' },
];
