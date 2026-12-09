import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { API_URL } from '../api.config';
import { ReviewService } from './review.service';

describe('ReviewService', () => {
  let service: ReviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('addReview POSTs a numeric rating and trimmed comment', () => {
    // The form may hand over the rating as a string; the backend needs a number.
    service.addReview(7, { rating: '4' as unknown as number, comment: '  Tasty  ' }).subscribe();
    const req = http.expectOne(`${API_URL}/user/recipes/7/reviews`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ rating: 4, comment: 'Tasty' });
    req.flush({});
  });

  it('updateReview PUTs to the review URL', () => {
    service.updateReview(7, 'r1', { rating: 5, comment: 'Even better' }).subscribe();
    const req = http.expectOne(`${API_URL}/user/recipes/7/reviews/r1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ rating: 5, comment: 'Even better' });
    req.flush({});
  });

  it('deleteReview DELETEs the review URL', () => {
    service.deleteReview(7, 'r1').subscribe();
    const req = http.expectOne(`${API_URL}/user/recipes/7/reviews/r1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({});
  });

  it('getMyReviews GETs /user/reviews', () => {
    service.getMyReviews().subscribe();
    expect(http.expectOne(`${API_URL}/user/reviews`).request.method).toBe('GET');
  });
});
