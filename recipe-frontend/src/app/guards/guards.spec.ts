import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { AuthService } from '../services/auth.service';
import { adminGuard } from './admin.guard';
import { authGuard } from './auth.guard';

describe('route guards', () => {
  const role = signal<string | null>(null); // null = guest
  const authStub = {
    isLoggedIn: computed(() => role() !== null),
    isAdmin: computed(() => role() === 'admin'),
  };
  const route = {} as ActivatedRouteSnapshot;
  const state = (url: string) => ({ url }) as RouterStateSnapshot;

  beforeEach(() => {
    role.set(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authStub }],
    });
  });

  const run = (guard: typeof authGuard, url: string) =>
    TestBed.runInInjectionContext(() => guard(route, state(url)));
  const asUrl = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  describe('authGuard', () => {
    it('lets a logged-in user through', () => {
      role.set('user');
      expect(run(authGuard, '/my-reviews')).toBe(true);
    });

    it('sends a guest to /login with a returnUrl', () => {
      expect(asUrl(run(authGuard, '/my-reviews'))).toBe('/login?returnUrl=%2Fmy-reviews');
    });
  });

  describe('adminGuard', () => {
    it('lets an admin through', () => {
      role.set('admin');
      expect(run(adminGuard, '/admin')).toBe(true);
    });

    it('sends a guest to /login with a returnUrl', () => {
      expect(asUrl(run(adminGuard, '/admin'))).toBe('/login?returnUrl=%2Fadmin');
    });

    it('sends a logged-in non-admin to /recipes', () => {
      role.set('user');
      expect(asUrl(run(adminGuard, '/admin'))).toBe('/recipes');
    });
  });
});
