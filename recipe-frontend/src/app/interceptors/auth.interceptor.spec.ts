import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { provideRouter } from '@angular/router';

import { API_URL } from '../api.config';
import { CurrentUser } from '../models/auth';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  const user = signal<CurrentUser | null>(null);
  const authStub = {
    currentUser: user.asReadonly(),
    isLoggedIn: computed(() => user() !== null),
    logout: vi.fn(),
  };
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    user.set(null);
    authStub.logout.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('adds no Authorization header when there is no token', () => {
    http.get(`${API_URL}/guest/recipes`).subscribe();
    const req = controller.expectOne(`${API_URL}/guest/recipes`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('adds "Bearer <token>" to backend requests when logged in', () => {
    user.set({ username: 'alice', role: 'user', token: 'tok-123' });
    http.get(`${API_URL}/user/reviews`).subscribe();
    const req = controller.expectOne(`${API_URL}/user/reviews`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok-123');
    req.flush({});
  });

  it('never sends the token to other hosts', () => {
    user.set({ username: 'alice', role: 'user', token: 'tok-123' });
    http.get('https://example.com/data').subscribe();
    const req = controller.expectOne('https://example.com/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('logs out on a 401 from the backend while logged in', () => {
    user.set({ username: 'alice', role: 'user', token: 'tok-123' });
    http.get(`${API_URL}/user/reviews`).subscribe({ error: () => {} });
    controller
      .expectOne(`${API_URL}/user/reviews`)
      .flush({ message: 'Token expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(authStub.logout).toHaveBeenCalled();
  });
});
