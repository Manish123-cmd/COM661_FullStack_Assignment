import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { FallingHero } from '../../components/falling-hero/falling-hero';
import { RecipeMarquee } from '../../components/recipe-marquee/recipe-marquee';
import { StatsStrip } from '../../components/stats-strip/stats-strip';
import { BookOrbit } from '../../components/book-orbit/book-orbit';
import { RecipeShelf } from '../../components/recipe-shelf/recipe-shelf';
import { TopRatedCarousel, TopRatedItem } from '../../components/top-rated-carousel/top-rated-carousel';
import { RecipeService } from '../../services/recipe.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, averageRating } from '../../models/recipe';
import { TOP_RATED_PHOTOS } from '../../config/featured-recipes';

const PAGE_SIZE = 50;          // backend maximum for ?limit=
const MAX_PAGES = 10;          // safety cap: never fetch more than 500 recipes here

@Component({
  selector: 'app-home',
  imports: [FallingHero, RecipeMarquee, StatsStrip, BookOrbit, RecipeShelf, TopRatedCarousel],
  templateUrl: './home.html',
})
export class Home {
  private destroyRef = inject(DestroyRef);
  private recipeService = inject(RecipeService);

  // All recipes: shared by the hero, the Explore shelf and the Top rated section.
  protected allRecipes = signal<Recipe[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  // The Top rated carousel: the dishes we have photos for, best rated first
  // (then most reviewed), with live data from the API.
  topRated = computed<TopRatedItem[]>(() => {
    const byId = new Map(this.allRecipes().map(r => [r.recipe_id, r]));
    return TOP_RATED_PHOTOS.flatMap(photo => {
      const recipe = byId.get(photo.recipeId);
      return recipe ? [{ recipe, image: photo.image, alt: photo.alt }] : [];
    }).sort(
      (a, b) =>
        (averageRating(b.recipe.reviews) ?? 0) - (averageRating(a.recipe.reviews) ?? 0) ||
        b.recipe.reviews.length - a.recipe.reviews.length,
    );
  });

  constructor() {
    this.loadTopRated();
  }

  // The backend has no "sort by rating", so read every recipe with the existing
  // GET /guest/recipes endpoint (50 per page) and rank them here.
  loadTopRated(): void {
    this.loading.set(true);
    this.error.set(null);
    this.recipeService
      .getRecipes({ page: 1, limit: PAGE_SIZE })
      .pipe(
        switchMap(first => {
          const pages = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE));
          if (pages <= 1) {
            return of(first.recipes);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.recipeService.getRecipes({ page: i + 2, limit: PAGE_SIZE }),
          );
          return forkJoin(rest).pipe(
            map(results => [first, ...results].flatMap(result => result.recipes)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: recipes => {
          this.allRecipes.set(recipes);
          this.loading.set(false);
        },
        error: err => {
          this.error.set(apiErrorMessage(err));
          this.loading.set(false);
        },
      });
  }
}
