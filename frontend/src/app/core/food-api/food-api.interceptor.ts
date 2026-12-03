import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { FoodApi } from './food-api';

/** Ajoute le JWT de l'API alimentaire, uniquement sur ses propres requêtes. */
export const foodApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.foodApiUrl)) return next(req);

  const token = inject(FoodApi).token();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};
