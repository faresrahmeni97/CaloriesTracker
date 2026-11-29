import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { TrackingStore } from './tracking-store';

/** Accès retiré ou réduit pendant la consultation d'un autre suivi (403) : retour à son propre suivi. */
export const sharedViewInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.params.has('ownerId')) return next(req);

  const store = inject(TrackingStore);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 403) store.viewProfile(null);
      return throwError(() => err);
    }),
  );
};
