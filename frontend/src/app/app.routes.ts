import { Routes } from '@angular/router';
import { appGuard, guestGuard, onboardingGuard } from './core/auth/guards';

/** Les titres sont traduits et suffixés par I18nTitleStrategy. */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    data: { mode: 'login' },
    title: 'Connexion',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    data: { mode: 'register' },
    title: 'Inscription',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'onboarding',
    canActivate: [onboardingGuard],
    title: 'Objectifs',
    loadComponent: () => import('./features/onboarding/onboarding').then((m) => m.Onboarding),
  },
  {
    path: '',
    canActivate: [appGuard],
    loadComponent: () => import('./features/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'summary' },
      {
        path: 'summary',
        title: 'Résumé',
        loadComponent: () => import('./features/summary/summary').then((m) => m.Summary),
      },
      {
        path: 'trends',
        title: 'Tendances',
        loadComponent: () => import('./features/trends/trends').then((m) => m.Trends),
      },
      {
        path: 'weight',
        title: 'Poids',
        loadComponent: () => import('./features/weight/weight-page').then((m) => m.WeightPage),
      },
      {
        path: 'awards',
        title: 'Trophées',
        loadComponent: () => import('./features/awards/awards').then((m) => m.Awards),
      },
      {
        path: 'journal',
        title: 'Journal',
        loadComponent: () => import('./features/history/history').then((m) => m.History),
      },
      {
        path: 'showcase',
        title: 'Vitrine des animations',
        loadComponent: () => import('./features/showcase/showcase').then((m) => m.Showcase),
      },
      {
        path: 'profile',
        title: 'Profil',
        loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
