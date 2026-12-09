import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_URL } from '../api.config';
import { Recipe, RecipeFilters, RecipePage, RecipeReviews, Review } from '../models/recipe';

// All guest (public) recipe endpoints of the Flask backend.
@Injectable({ providedIn: 'root' })
export class RecipeService {
  private http = inject(HttpClient);

  // GET /guest/recipes?ingredient=&tag=&max_minutes=&page=&limit=
  getRecipes(filters: RecipeFilters = {}): Observable<RecipePage> {
    const params = recipeParams(filters);
    return this.http.get<RecipePage>(`${API_URL}/guest/recipes`, { params });
  }

  // GET /guest/recipes/<recipe_id>
  getRecipe(recipeId: number): Observable<Recipe> {
    return this.http.get<Recipe>(`${API_URL}/guest/recipes/${recipeId}`);
  }

  // GET /guest/recipes/<recipe_id>/reviews
  getReviews(recipeId: number): Observable<RecipeReviews> {
    return this.http.get<RecipeReviews>(`${API_URL}/guest/recipes/${recipeId}/reviews`);
  }

  // GET /guest/recipes/<recipe_id>/reviews/<review_id>
  getReview(recipeId: number, reviewId: string): Observable<Review> {
    return this.http.get<Review>(`${API_URL}/guest/recipes/${recipeId}/reviews/${reviewId}`);
  }
}

/**
 * Query string for GET /guest/recipes and GET /admin/recipes (same params).
 * Only filters that have a value are sent.
 */
export function recipeParams(filters: RecipeFilters): HttpParams {
  let params = new HttpParams()
    .set('page', filters.page ?? 1)
    .set('limit', filters.limit ?? 12);

  // Only send filters that actually have a value.
  if (filters.ingredient?.trim()) {
    params = params.set('ingredient', filters.ingredient.trim());
  }
  if (filters.tag?.trim()) {
    params = params.set('tag', filters.tag.trim());
  }
  if (filters.max_minutes !== null && filters.max_minutes !== undefined) {
    params = params.set('max_minutes', filters.max_minutes);
  }
  return params;
}
