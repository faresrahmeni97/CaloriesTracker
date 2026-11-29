import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Connecté ET onboarding terminé. */
export const appGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.parseUrl('/login');
  if (!user.onboardingCompleted) return router.parseUrl('/onboarding');
  return true;
};

/** Connecté mais onboarding pas encore fait. */
export const onboardingGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.parseUrl('/login');
  if (user.onboardingCompleted) return router.parseUrl('/');
  return true;
};

/** Pages login/register : uniquement déconnecté. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.user() ? inject(Router).parseUrl('/') : true;
};
