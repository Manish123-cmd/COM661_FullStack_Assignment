import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_URL } from '../api.config';
import {
  AddReviewResponse,
  MessageResponse,
  MyReviewsResponse,
  ReviewInput,
} from '../models/review';

// Logged-in user review endpoints. The auth interceptor adds the Bearer token.
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private http = inject(HttpClient);

  // POST /user/recipes/<recipe_id>/reviews -> 201 with the new review
  addReview(recipeId: number, review: ReviewInput): Observable<AddReviewResponse> {
    return this.http.post<AddReviewResponse>(
      `${API_URL}/user/recipes/${recipeId}/reviews`,
      toBody(review),
    );
  }

  // PUT /user/recipes/<recipe_id>/reviews/<review_id> (403 if not the user's own review)
  updateReview(recipeId: number, reviewId: string, review: ReviewInput): Observable<MessageResponse> {
    return this.http.put<MessageResponse>(
      `${API_URL}/user/recipes/${recipeId}/reviews/${reviewId}`,
      toBody(review),
    );
  }

  // DELETE /user/recipes/<recipe_id>/reviews/<review_id> (403 if not the user's own review)
  deleteReview(recipeId: number, reviewId: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(
      `${API_URL}/user/recipes/${recipeId}/reviews/${reviewId}`,
    );
  }

  // GET /user/reviews
  getMyReviews(): Observable<MyReviewsResponse> {
    return this.http.get<MyReviewsResponse>(`${API_URL}/user/reviews`);
  }
}

// The backend rejects a rating sent as a string ("4"), so always send a number.
function toBody(review: ReviewInput): ReviewInput {
  return { rating: Number(review.rating), comment: review.comment.trim() };
}
