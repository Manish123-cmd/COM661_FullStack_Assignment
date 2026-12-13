import { HttpErrorResponse } from '@angular/common/http';

// Turn an HTTP error into a short message we can show on screen.
export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    // 0 = no response at all; 502/504 (or a plain-text 500) = the backend is
    // down: Flask not running locally, or the hosted server still waking up.
    if (error.status === 0 || error.status === 502 || error.status === 504 ||
        (error.status === 500 && typeof error.error === 'string')) {
      return "Can't reach the server. It may be waking up — please try again in a few seconds.";
    }
    // Rate limit (login 5/min, register 3/min, reviews 20/min per IP).
    if (error.status === 429) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    // Request body over the backend's 100 KB limit.
    if (error.status === 413) {
      return 'That is too much text to send at once. Please shorten it and try again.';
    }
    // Flask always replies with { "message": "..." } on errors.
    if (error.error && typeof error.error.message === 'string') {
      return error.error.message;
    }
    return `Request failed (${error.status} ${error.statusText})`;
  }
  return 'Something went wrong.';
}
