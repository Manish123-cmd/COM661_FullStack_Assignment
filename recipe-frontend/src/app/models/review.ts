import { CurrentUser } from './auth';
import { Review } from './recipe';

// Body of POST and PUT /user/recipes/<id>/reviews[/<review_id>].
// rating must be a JSON integer from 1 to 5.
export interface ReviewInput {
  rating: number;
  comment: string;
}

// 201 response of POST /user/recipes/<id>/reviews
export interface AddReviewResponse {
  message: string;
  recipe_id: number;
  review: Review;
}

// 200 response of PUT and DELETE review endpoints
export interface MessageResponse {
  message: string;
}

// One entry of GET /user/reviews
export interface MyReview {
  recipe_id: number;
  recipe_name: string;
  review: Review;
}

// Response of GET /user/reviews
export interface MyReviewsResponse {
  total: number;
  reviews: MyReview[];
}

// A review belongs to the user if they wrote it through this application.
// (Reviews imported from food.com can never be edited.)
export function isOwnReview(review: Review, user: CurrentUser | null): boolean {
  return !!user?.user_id && review.source === 'application' && review.user_id === user.user_id;
}

// "★★★☆☆" for a rating of 3.
export function starString(rating: number): string {
  const full = Math.max(0, Math.min(5, Math.round(rating)));
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}
