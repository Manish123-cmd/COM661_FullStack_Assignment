import { HttpErrorResponse } from '@angular/common/http';

import { apiErrorMessage } from './api-error';

const http = (status: number, error: unknown = null) =>
  new HttpErrorResponse({ status, statusText: 'x', error });

describe('apiErrorMessage', () => {
  it('explains a rate limit (429)', () => {
    expect(apiErrorMessage(http(429, { message: 'Too many attempts. Try again in a minute.' })))
      .toBe('Too many attempts. Please wait a minute and try again.');
  });

  it('explains a request that is too large (413)', () => {
    expect(apiErrorMessage(http(413))).toContain('too much text');
  });

  it('shows the backend message for other errors', () => {
    expect(apiErrorMessage(http(400, { message: 'Comment is required' }))).toBe('Comment is required');
  });

  it('says the server cannot be reached when there is no response', () => {
    expect(apiErrorMessage(http(0))).toContain("Can't reach the server");
  });
});
