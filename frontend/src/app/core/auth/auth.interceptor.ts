import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Runs for every HttpClient request:
 *  1. adds "Authorization: Bearer <token>" to our own /api calls (never to other sites);
 *  2. if the server answers 401 (token expired or invalid), logs out and sends the user to login,
 *     remembering the page so they return to it.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();

  const isApi = req.url.startsWith('/api/');
  const authed = isApi && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authed).pipe(
    catchError((error: unknown) => {
      const isLoginCall = req.url === '/api/auth/login';
      if (error instanceof HttpErrorResponse && error.status === 401 && isApi && !isLoginCall && auth.isLoggedIn()) {
        auth.logout(router.url);
      }
      return throwError(() => error);
    }),
  );
};
