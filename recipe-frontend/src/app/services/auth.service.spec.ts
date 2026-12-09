import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { API_URL } from '../api.config';
import { AuthService, isTokenExpired } from './auth.service';

// A JWT whose payload only carries "exp" (signature is not checked client-side).
function fakeJwt(expSeconds: number): string {
  const payload = btoa(JSON.stringify({ exp: expSeconds }))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
}

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    // logout() navigates to /login, which does not exist in this test's router.
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  }

  function login(role: string, token = 'tok-123'): void {
    service.login({ username: 'alice', password: 'secret' }).subscribe();
    const req = http.expectOne(`${API_URL}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'alice', password: 'secret' });
    req.flush({ message: 'ok', username: 'alice', role, token });
    http
      .expectOne(`${API_URL}/user/profile`)
      .flush({ user_id: 'u1', username: 'alice', role });
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('login stores the token in the signal and localStorage', () => {
    setup();
    login('user');

    expect(service.isLoggedIn()).toBe(true);
    expect(service.currentUser()?.token).toBe('tok-123');
    expect(service.currentUser()?.user_id).toBe('u1');
    expect(JSON.parse(localStorage.getItem('currentUser')!).token).toBe('tok-123');
  });

  it('logout clears the session and goes to /login', () => {
    setup();
    login('user');

    service.logout('/recipes/1');

    expect(service.isLoggedIn()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/recipes/1' } });
  });

  it('isAdmin is true only for the admin role', () => {
    setup();
    login('user');
    expect(service.isAdmin()).toBe(false);

    service.logout();
    login('admin');
    expect(service.isAdmin()).toBe(true);
  });

  it('restores a saved, unexpired session on start', () => {
    const token = fakeJwt(Math.floor(Date.now() / 1000) + 600);
    localStorage.setItem('currentUser', JSON.stringify({ username: 'bob', role: 'admin', token }));
    setup();

    expect(service.currentUser()?.username).toBe('bob');
    expect(service.isAdmin()).toBe(true);
  });

  it('drops a saved session whose token has expired', () => {
    const token = fakeJwt(Math.floor(Date.now() / 1000) - 60);
    localStorage.setItem('currentUser', JSON.stringify({ username: 'bob', role: 'user', token }));
    setup();

    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('isTokenExpired treats garbage as expired', () => {
    expect(isTokenExpired('not-a-jwt')).toBe(true);
    expect(isTokenExpired(fakeJwt(Math.floor(Date.now() / 1000) + 600))).toBe(false);
  });
});
