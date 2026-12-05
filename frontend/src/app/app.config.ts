import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { AppTitleStrategy } from './core/app-title.strategy';
import { authInterceptor } from './core/auth/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),           // route params/data arrive as component inputs
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])), // bearer token + 401 handling
    { provide: TitleStrategy, useExisting: AppTitleStrategy }, // same instance the shell reads pageTitle from
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
    provideNativeDateAdapter(),                               // Material datepickers use JS Date
    { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },           // dd/mm/yyyy, weeks start on Monday
  ],
};
