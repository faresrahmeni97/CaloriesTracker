import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { sharedViewInterceptor } from './core/shared-view.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, sharedViewInterceptor])),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions()),
    // Restaure la session avant la première navigation (les guards lisent l'utilisateur).
    provideAppInitializer(() => inject(AuthService).restoreSession()),
  ],
};
