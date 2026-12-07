import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { lang } from '../i18n/i18n';

const PUBLIC_AUTH = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh'];

/** Ajoute la langue et le Bearer, et rejoue la requête après un refresh en cas de 401. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Messages d'erreur et trophées dans la langue de l'interface.
  if (req.url.startsWith(environment.apiUrl)) req = req.clone({ setHeaders: { 'Accept-Language': lang() } });
  if (!req.url.startsWith(environment.apiUrl) || PUBLIC_AUTH.some(p => req.url.endsWith(p))) {
    return next(req);
  }

  const auth = inject(AuthService);
  const withToken = (r: HttpRequest<unknown>, token: string | null) =>
    token ? r.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : r;

  return next(withToken(req, auth.accessToken)).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) return throwError(() => err);

      return auth.refresh().pipe(
        catchError(refreshErr => {
          auth.sessionExpired();
          return throwError(() => refreshErr);
        }),
        switchMap(token => next(withToken(req, token))),
      );
    }),
  );
};
