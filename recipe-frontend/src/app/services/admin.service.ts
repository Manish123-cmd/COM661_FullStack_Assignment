import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

import { API_URL } from '../api.config';
import { Analytics, CreateRecipeResponse, NewRecipe, RecipeInput } from '../models/admin';
import { MessageResponse } from '../models/review';
import { RecipeFilters, RecipePage } from '../models/recipe';
import { recipeParams } from './recipe.service';
import { RecipeCatalog } from './recipe-catalog.service';

// Administrator endpoints. All of them need an admin token (403 otherwise);
// the auth interceptor adds the token.
@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);
  private catalog = inject(RecipeCatalog);
  /** After a change, the cached full recipe list is out of date. */
  private changed = <T>() => tap<T>(() => this.catalog.invalidate());

  // GET /admin/recipes?ingredient=&tag=&max_minutes=&page=&limit= (same as the guest list)
  getAdminRecipes(filters: RecipeFilters = {}): Observable<RecipePage> {
    return this.http.get<RecipePage>(`${API_URL}/admin/recipes`, { params: recipeParams(filters) });
  }

  // POST /admin/recipes -> 201, or 409 if recipe_id already exists
  createRecipe(recipe: NewRecipe): Observable<CreateRecipeResponse> {
    return this.http.post<CreateRecipeResponse>(`${API_URL}/admin/recipes`, recipe).pipe(this.changed());
  }

  // PUT /admin/recipes/<recipe_id>
  updateRecipe(recipeId: number, recipe: RecipeInput): Observable<MessageResponse> {
    return this.http.put<MessageResponse>(`${API_URL}/admin/recipes/${recipeId}`, recipe).pipe(this.changed());
  }

  // DELETE /admin/recipes/<recipe_id> (also deletes its reviews)
  deleteRecipe(recipeId: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${API_URL}/admin/recipes/${recipeId}`).pipe(this.changed());
  }

  // DELETE /admin/recipes/<recipe_id>/reviews/<review_id> (any review, any source)
  deleteReview(recipeId: number, reviewId: string): Observable<MessageResponse> {
    return this.http
      .delete<MessageResponse>(`${API_URL}/admin/recipes/${recipeId}/reviews/${reviewId}`)
      .pipe(this.changed());
  }

  // GET /admin/analytics
  getAnalytics(): Observable<Analytics> {
    return this.http.get<Analytics>(`${API_URL}/admin/analytics`);
  }
}
