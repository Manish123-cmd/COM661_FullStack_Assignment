import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { FallingHero } from '../../components/falling-hero/falling-hero';
import { IntroSplash } from '../../components/intro-splash/intro-splash';
import { LasagneLayers } from '../../components/lasagne-layers/lasagne-layers';
import { RecipeOrb } from '../../components/recipe-orb/recipe-orb';
import { RecipeCard } from '../../components/recipe-card/recipe-card';
import { RecipeCardSkeleton } from '../../components/recipe-card-skeleton/recipe-card-skeleton';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { RecipeService } from '../../services/recipe.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, Review } from '../../models/recipe';

const PAGE_SIZE = 50;          // backend maximum for ?limit=
const MAX_PAGES = 10;          // safety cap: never fetch more than 500 recipes here
const TOP_RATED_COUNT = 6;
// Bayesian average: each recipe gets PRIOR_WEIGHT "virtual" ratings at the overall
// mean, so one 5-star review doesn't outrank twenty 4.8-star reviews.
const PRIOR_WEIGHT = 2;

@Component({
  selector: 'app-home',
  imports: [RouterLink, FallingHero, IntroSplash, LasagneLayers, RecipeOrb, RecipeCard, RecipeCardSkeleton, EmptyState, ErrorState],
  templateUrl: './home.html',
})
export class Home {
  private destroyRef = inject(DestroyRef);
  private recipeService = inject(RecipeService);

  // All recipes: shared by the globe and the Top rated section.
  protected allRecipes = signal<Recipe[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  topRated = computed(() => pickTopRated(this.allRecipes(), TOP_RATED_COUNT));
  readonly skeletons = Array.from({ length: TOP_RATED_COUNT }, (_, i) => i);

  constructor() {
    this.loadTopRated();
  }

  // "Get started" (on the globe): back to the search box at the top and focus it.
  getStarted(): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    document.getElementById('home-ingredient')?.focus({ preventScroll: true });
  }

  // "Skip the list of recipes" (after the globe): continue at Top rated.
  skipToTopRated(): void {
    const heading = document.getElementById('top-rated-title');
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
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

function validRatings(reviews: Review[]): number[] {
  return reviews.map(r => r.rating).filter(r => typeof r === 'number' && r >= 1 && r <= 5);
}

function pickTopRated(recipes: Recipe[], count: number): Recipe[] {
  const rated = recipes
    .map(recipe => ({ recipe, ratings: validRatings(recipe.reviews) }))
    .filter(item => item.ratings.length > 0);
  if (rated.length === 0) {
    return [];
  }

  const all = rated.flatMap(item => item.ratings);
  const overallMean = all.reduce((sum, r) => sum + r, 0) / all.length;

  return rated
    .map(item => ({
      recipe: item.recipe,
      count: item.ratings.length,
      score:
        (item.ratings.reduce((sum, r) => sum + r, 0) + PRIOR_WEIGHT * overallMean) /
        (item.ratings.length + PRIOR_WEIGHT),
    }))
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, count)
    .map(item => item.recipe);
}
