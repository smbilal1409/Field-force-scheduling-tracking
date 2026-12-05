import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/user';
import { AuthService } from './auth.service';

/**
 * Route guards decide which pages the browser may open. They are for a good experience only –
 * the API enforces the same roles on every request, so changing these in DevTools gains nothing.
 */

/** Only for a specific set of roles. Logged out → login; wrong role → your own start page. */
export function roleGuard(roles: readonly UserRole[]): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.isLoggedIn()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    return auth.hasRole(roles) ? true : router.parseUrl(auth.landingPath());
  };
}

/** The login page: already logged in → go to your start page instead. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? inject(Router).parseUrl(auth.landingPath()) : true;
};

/** The empty path "/": send everyone to the right place. */
export const landingGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return inject(Router).parseUrl(auth.landingPath());
};
