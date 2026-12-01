import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, combineLatest, of, startWith, switchMap, tap } from 'rxjs';

import { RecipeCard } from '../../components/recipe-card/recipe-card';
import { RecipeCardSkeleton } from '../../components/recipe-card-skeleton/recipe-card-skeleton';
import { RecipeFilmstrip } from '../../components/recipe-filmstrip/recipe-filmstrip';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { RecipeService } from '../../services/recipe.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe } from '../../models/recipe';

@Component({
  selector: 'app-recipe-list',
  imports: [RouterLink, FormsModule, RecipeCard, RecipeCardSkeleton, RecipeFilmstrip, EmptyState, ErrorState],
  templateUrl: './recipe-list.html',
  styleUrl: './recipe-list.css',
})
export class RecipeList {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private recipeService = inject(RecipeService);

  readonly limit = 12;

  // Data coming back from the API
  recipes = signal<Recipe[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal<string | null>(null);

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));
  firstShown = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.limit + 1));
  lastShown = computed(() => Math.min(this.page() * this.limit, this.total()));

  // Filter form fields (bound with ngModel)
  ingredient = '';
  tag = '';
  maxMinutes: number | null = null;

  readonly skeletons = Array.from({ length: 6 }, (_, i) => i);

  // Search results are shown in the 3D filmstrip by default; browsing without
  // a search keeps the grid. The toggle remembers the choice while on this page.
  searchActive = signal(false);
  view = signal<'filmstrip' | 'grid'>('filmstrip');
  showFilmstrip = computed(() => this.searchActive() && this.view() === 'filmstrip');

  // "Try again" after an error re-runs the current search.
  private reload$ = new Subject<void>();

  constructor() {
    // The URL query string is the single source of truth for filters and page,
    // so searches can be bookmarked and survive a page refresh.
    combineLatest([this.route.queryParamMap, this.reload$.pipe(startWith(undefined))])
      .pipe(
        tap(([params]) => {
          this.ingredient = params.get('ingredient') ?? '';
          this.tag = params.get('tag') ?? '';
          const max = params.get('max_minutes');
          this.maxMinutes = max !== null && max !== '' ? Number(max) : null;
          this.page.set(Math.max(1, Number(params.get('page')) || 1));
          // Decided from the URL (the applied search), not from what is typed in the form.
          this.searchActive.set(!!(this.ingredient || this.tag || this.maxMinutes !== null));
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(() =>
          this.recipeService
            .getRecipes({
              ingredient: this.ingredient,
              tag: this.tag,
              max_minutes: this.maxMinutes,
              page: this.page(),
              limit: this.limit,
            })
            .pipe(
              catchError(err => {
                this.error.set(apiErrorMessage(err));
                return of(null);
              }),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(result => {
        this.loading.set(false);
        if (result) {
          this.recipes.set(result.recipes);
          this.total.set(result.total);
        } else {
          this.recipes.set([]);
          this.total.set(0);
        }
      });
  }

  // Apply the filter form: update the URL and let the subscription above fetch.
  search(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ingredient: this.ingredient.trim() || null,
        tag: this.tag.trim() || null,
        max_minutes: this.maxMinutes ?? null,
        page: null,
      },
    });
  }

  retry(): void {
    this.reload$.next();
  }

  clearFilters(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) {
      return;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  // Page numbers to show around the current page, e.g. [3, 4, 5, 6, 7]
  pageNumbers = computed(() => {
    const current = this.page();
    const last = this.totalPages();
    const start = Math.max(1, Math.min(current - 2, last - 4));
    const end = Math.min(last, start + 4);
    const pages: number[] = [];
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    return pages;
  });

  hasFilters(): boolean {
    return !!(this.ingredient || this.tag || this.maxMinutes !== null);
  }
}
