import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, shareReplay, switchMap, tap } from 'rxjs';

import { Recipe } from '../models/recipe';
import { RecipeService } from './recipe.service';

const PAGE_SIZE = 50;            // backend maximum for ?limit=
const MAX_PAGES = 10;            // safety cap: 500 recipes
const MAX_AGE_MS = 2 * 60_000;   // refetch after a while, so new reviews show up

/**
 * Every recipe, read once with GET /guest/recipes (50 per request) and shared
 * by the pages that split or rank the whole collection. Admin changes call
 * invalidate(), and the copy also expires after two minutes.
 */
@Injectable({ providedIn: 'root' })
export class RecipeCatalog {
  private recipeService = inject(RecipeService);
  private cache$: Observable<Recipe[]> | null = null;
  private loadedAt = 0;

  all(): Observable<Recipe[]> {
    if (!this.cache$ || Date.now() - this.loadedAt > MAX_AGE_MS) {
      this.loadedAt = Date.now();
      this.cache$ = this.recipeService.getRecipes({ page: 1, limit: PAGE_SIZE }).pipe(
        switchMap(first => {
          const pages = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE));
          if (pages <= 1) {
            return of(first.recipes);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.recipeService.getRecipes({ page: i + 2, limit: PAGE_SIZE }),
          );
          return forkJoin(rest).pipe(map(more => [first, ...more].flatMap(p => p.recipes)));
        }),
        // A failed load is not kept: the next call tries again.
        tap({ error: () => (this.cache$ = null) }),
        shareReplay(1),
      );
    }
    return this.cache$;
  }

  invalidate(): void {
    this.cache$ = null;
  }
}
