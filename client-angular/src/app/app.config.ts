import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { routes } from './app.routes';

/** Not signed in (or session expired): go to the server's login page. */
const loginRedirect: HttpInterceptorFn = (req, next) =>
  next(req).pipe(catchError((err: HttpErrorResponse) => {
    if (err.status === 401) window.location.href = '/login';
    return throwError(() => err);
  }));

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([loginRedirect])),
  ],
};
