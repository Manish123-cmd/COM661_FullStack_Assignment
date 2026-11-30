import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';

import { API_URL } from '../api.config';
import {
  Credentials,
  CurrentUser,
  LoginResponse,
  RegisterResponse,
  SessionCheckResponse,
  UserProfile,
} from '../models/auth';

const STORAGE_KEY = 'currentUser';

// Account endpoints of the Flask backend, plus the logged-in user's state.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  private user = signal<CurrentUser | null>(null);

  // Read-only view of the logged-in user for components.
  readonly currentUser = this.user.asReadonly();
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  constructor() {
    this.restoreSession();
  }

  // POST /auth/register
  // 201 -> RegisterResponse, 400 -> invalid input, 409 -> username already exists
  register(credentials: Credentials): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(`${API_URL}/auth/register`, credentials);
  }

  // POST /auth/login
  // 200 -> LoginResponse (with token), 401 -> wrong username or password
  // Completes after the profile (user_id) has also been loaded.
  login(credentials: Credentials): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API_URL}/auth/login`, credentials).pipe(
      tap(response =>
        this.saveUser({ username: response.username, role: response.role, token: response.token }),
      ),
      switchMap(response => this.loadProfile().pipe(map(() => response))),
    );
  }

  // GET /user/profile
  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${API_URL}/user/profile`);
  }

  // Fetch the profile and store user_id (needed to recognise the user's own reviews).
  // Errors are ignored here: a 401 already logs the user out via the interceptor.
  loadProfile(): Observable<UserProfile | null> {
    return this.getProfile().pipe(
      tap(profile => {
        const user = this.user();
        if (user) {
          this.saveUser({
            ...user,
            user_id: profile.user_id,
            username: profile.username,
            role: profile.role,
          });
        }
      }),
      catchError(() => of(null)),
    );
  }

  // Forget the user and go to the login page. Pass returnUrl so the user
  // comes back to the same page after logging in again.
  logout(returnUrl?: string): void {
    this.clearSession();
    this.router.navigate(['/login'], {
      queryParams: returnUrl ? { returnUrl } : {},
    });
  }

  // GET /auth/check: ask the backend whether the stored token is still valid.
  // A 401 here is handled by the auth interceptor, which logs the user out.
  checkSession(): Observable<SessionCheckResponse> {
    return this.http.get<SessionCheckResponse>(`${API_URL}/auth/check`);
  }

  // Load the user saved by a previous visit, unless the token has expired.
  // This does not navigate: a guest reading recipes should not be sent to /login.
  // The profile is refreshed later by App (calling HttpClient from this constructor
  // would make the auth interceptor inject AuthService while it is still being created).
  private restoreSession(): void {
    let saved: CurrentUser | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      saved = null;
    }

    if (saved?.token && saved.username && !isTokenExpired(saved.token)) {
      this.user.set(saved);
    } else {
      this.clearSession();
    }
  }

  private saveUser(user: CurrentUser): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    this.user.set(user);
  }

  private clearSession(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.user.set(null);
  }
}

// Read the "exp" claim (seconds since 1970) from a JWT without a library.
// A token that cannot be decoded is treated as expired.
export function isTokenExpired(token: string): boolean {
  try {
    const payload = token.split('.')[1];
    // JWTs use base64url: swap the URL-safe characters and restore padding for atob.
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const { exp } = JSON.parse(atob(padded));
    return typeof exp !== 'number' || exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
