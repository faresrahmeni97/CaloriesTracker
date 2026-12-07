import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { I18nTitleStrategy } from './core/i18n/title-strategy';
import { AuthService } from './core/auth/auth.service';
import { foodApiInterceptor } from './core/food-api/food-api.interceptor';
import { sharedViewInterceptor } from './core/shared-view.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, sharedViewInterceptor, foodApiInterceptor])),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      // Nouvel écran : en haut de page ; retour arrière : position précédente.
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: I18nTitleStrategy },
    // Restaure la session avant la première navigation (les guards lisent l'utilisateur).
    provideAppInitializer(() => inject(AuthService).restoreSession()),
  ],
};
