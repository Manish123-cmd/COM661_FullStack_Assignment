import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { API_URL } from '../api.config';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

// Adds the JWT to every backend request, and logs the user out when the
// backend says the token is no longer accepted (401).
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  const isApiRequest = req.url.startsWith(`${API_URL}/`);
  const isLoginRequest = req.url === `${API_URL}/auth/login`;
  const token = auth.currentUser()?.token;

  if (isApiRequest && token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      // A 401 from /auth/login only means a wrong password, not an expired session.
      // Only log out if someone was logged in, so guests are not sent to /login.
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest &&
        !isLoginRequest &&
        auth.isLoggedIn()
      ) {
        auth.logout(router.url);
        toast.info('Your session has expired. Please log in again.');
      }
      return throwError(() => error);
    }),
  );
};
