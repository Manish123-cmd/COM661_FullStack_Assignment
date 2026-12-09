import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';

/**
 * Shared by the admin pages: when the backend answers 403 (the token is not
 * an admin's any more), the admin layout swaps the page for an
 * "Admin access required" message. A 401 is handled by the auth interceptor.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccess {
  readonly denied = signal(false);

  /** True (and the page is swapped) if this error is a 403. */
  check(error: unknown): boolean {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.denied.set(true);
      return true;
    }
    return false;
  }
}
