import { HttpErrorResponse } from '@angular/common/http';

// Turn an HTTP error into a short message we can show on screen.
export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    // 0 = no response at all; 500/502/504 from the dev proxy = Flask is not running.
    if (error.status === 0 || error.status === 502 || error.status === 504 ||
        (error.status === 500 && typeof error.error === 'string')) {
      return 'Cannot reach the backend. Is the Flask API running on port 5003?';
    }
    // Flask always replies with { "message": "..." } on errors.
    if (error.error && typeof error.error.message === 'string') {
      return error.error.message;
    }
    return `Request failed (${error.status} ${error.statusText})`;
  }
  return 'Something went wrong.';
}
