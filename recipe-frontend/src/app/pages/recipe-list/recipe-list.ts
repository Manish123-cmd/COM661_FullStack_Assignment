import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, catchError, combineLatest, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';

import { RecipeCard } from '../../components/recipe-card/recipe-card';
import { RecipeCardSkeleton } from '../../components/recipe-card-skeleton/recipe-card-skeleton';
import { RecipeFilmstrip } from '../../components/recipe-filmstrip/recipe-filmstrip';
import { RecipeBook } from '../../components/recipe-book/recipe-book';
import { Icon } from '../../components/icon/icon';
import { Reveal } from '../../directives/reveal';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { RecipeService } from '../../services/recipe.service';
import { RecipeCatalog } from '../../services/recipe-catalog.service';
import { RecipesHero, RecipeSearch } from '../../components/recipes-hero/recipes-hero';
import { PhotoRecipeGrid } from '../../components/photo-recipe-grid/photo-recipe-grid';
import { tagLabel } from '../../config/hidden-tags';
import { hasPhoto } from '../../utils/recipe-photo';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, RecipePage } from '../../models/recipe';
import { Flip, gsap } from '../../animation/gsap';

type View = 'filmstrip' | 'book' | 'grid';

@Component({
  selector: 'app-recipe-list',
  imports: [RouterLink, RecipeCard, RecipeCardSkeleton, RecipeFilmstrip, RecipeBook, EmptyState, ErrorState, Icon, Reveal, RecipesHero, PhotoRecipeGrid],
  templateUrl: './recipe-list.html',
  styleUrl: './recipe-list.css',
})
export class RecipeList {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private recipeService = inject(RecipeService);
  private catalog = inject(RecipeCatalog);

  readonly limit = 12;

  // Data coming back from the API
  recipes = signal<Recipe[]>([]);
  total = signal(0);
  page = signal(1);
  /** The results page whose recipes are currently shown (lags page while loading). */
  shownPage = signal(1);
  loading = signal(true);
  error = signal<string | null>(null);

  // Without a search: the whole collection (cached), split into recipes with
  // a photo (their own section) and the rest ("Browse all", paged here).
  photoRecipes = signal<Recipe[]>([]);
  catalogCount = signal<number | null>(null);
  readonly photoSkeletons = Array.from({ length: 3 }, (_, i) => i);

  /** "12 recipes with chicken, tagged Main Dish, ready in 30 min or less" */
  resultsHeading = computed(() => {
    const n = this.total();
    let text = `${n} ${n === 1 ? 'recipe' : 'recipes'}`;
    if (this.applied().ingredient) {
      text += ` with ${this.applied().ingredient}`;
    }
    if (this.applied().tag) {
      text += `${this.applied().ingredient ? ',' : ''} tagged ${tagLabel(this.applied().tag)}`;
    }
    if (this.applied().max !== null) {
      text += `${this.applied().ingredient || this.applied().tag ? ',' : ''} ready in ${this.applied().max} min or less`;
    }
    return text;
  });
  /** The filters in the URL (what the results show), for the heading and the hero. */
  applied = signal<{ ingredient: string; tag: string; max: number | null }>({ ingredient: '', tag: '', max: null });

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));
  firstShown = computed(() => (this.total() === 0 ? 0 : (this.shownPage() - 1) * this.limit + 1));
  lastShown = computed(() => Math.min(this.shownPage() * this.limit, this.total()));

  // Filter form fields (bound with ngModel)
  ingredient = '';
  tag = '';
  maxMinutes: number | null = null;

  readonly skeletons = Array.from({ length: 6 }, (_, i) => i);

  // How results are shown, kept in the URL (?view=). Without a search: Book on
  // wide screens (>= 992px), Grid on smaller ones. With a search the filmstrip
  // stays the default; Book and Grid can be chosen too.
  searchActive = signal(false);
  private viewParam = signal<string | null>(null);
  private wideQuery = window.matchMedia('(min-width: 992px)');
  private wide = signal(this.wideQuery.matches);
  viewOptions = computed<{ value: View; label: string }[]>(() =>
    this.searchActive()
      ? [{ value: 'filmstrip', label: 'Filmstrip' }, { value: 'book', label: 'Book' }, { value: 'grid', label: 'Grid' }]
      : [{ value: 'book', label: 'Book' }, { value: 'grid', label: 'Grid' }],
  );
  view = computed<View>(() => {
    const wanted = this.viewParam();
    if (this.viewOptions().some(o => o.value === wanted)) {
      return wanted as View;
    }
    return this.searchActive() ? 'filmstrip' : this.wide() ? 'book' : 'grid';
  });
  showFilmstrip = computed(() => this.view() === 'filmstrip');
  showBook = computed(() => this.view() === 'book');


  // "Try again" after an error re-runs the current search.
  private reload$ = new Subject<void>();

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private pendingFlip: ReturnType<typeof Flip.getState> | null = null;

  constructor() {
    // A view switch was asked for: once it has rendered, play the morph.
    effect(() => {
      this.view();
      const state = this.pendingFlip;
      if (!state) {
        return;
      }
      this.pendingFlip = null;
      afterNextRender(() => this.playFlip(state), { injector: this.injector });
    });

    const onWide = (e: MediaQueryListEvent) => this.wide.set(e.matches);
    this.wideQuery.addEventListener('change', onWide);
    inject(DestroyRef).onDestroy(() => this.wideQuery.removeEventListener('change', onWide));

    // The URL query string is the single source of truth for filters and page,
    // so searches can be bookmarked and survive a page refresh.
    // Only filters and page trigger a fetch (changing ?view= doesn't).
    const query$ = this.route.queryParamMap.pipe(
      tap(params => this.viewParam.set(params.get('view'))),
      map(params => ({
        ingredient: params.get('ingredient') ?? '',
        tag: params.get('tag') ?? '',
        max: params.get('max_minutes'),
        page: Math.max(1, Number(params.get('page')) || 1),
      })),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    );

    combineLatest([query$, this.reload$.pipe(startWith(undefined))])
      .pipe(
        tap(([q]) => {
          this.ingredient = q.ingredient;
          this.tag = q.tag;
          this.maxMinutes = q.max !== null && q.max !== '' ? Number(q.max) : null;
          this.page.set(q.page);
          this.applied.set({ ingredient: this.ingredient, tag: this.tag, max: this.maxMinutes });
          // Decided from the URL (the applied search), not from what is typed in the form.
          this.searchActive.set(!!(this.ingredient || this.tag || this.maxMinutes !== null));
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(() => {
          // A search: the API filters and pages, as before.
          const request = this.searchActive()
            ? this.recipeService.getRecipes({
                ingredient: this.ingredient,
                tag: this.tag,
                max_minutes: this.maxMinutes,
                page: this.page(),
                limit: this.limit,
              })
            : // No search: split the cached collection here; "Browse all" is paged locally.
              this.catalog.all().pipe(map(all => this.browsePage(all, this.page())));
          return request.pipe(
            catchError(err => {
              this.error.set(apiErrorMessage(err));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(result => {
        this.loading.set(false);
        if (result) {
          this.shownPage.set(result.page);
          this.recipes.set(result.recipes);
          this.total.set(result.total);
        } else {
          this.recipes.set([]);
          this.total.set(0);
        }
      });
  }

  /** Recipes with a photo go to their own section; the rest are paged 12 at a time. */
  private browsePage(all: Recipe[], page: number): RecipePage {
    this.catalogCount.set(all.length);
    this.photoRecipes.set(all.filter(r => hasPhoto(r.recipe_id)));
    const rest = all.filter(r => !hasPhoto(r.recipe_id));
    const last = Math.max(1, Math.ceil(rest.length / this.limit));
    const p = Math.min(page, last);
    return { page: p, limit: this.limit, total: rest.length, recipes: rest.slice((p - 1) * this.limit, p * this.limit) };
  }

  // Navigations that only change the view or the book's page keep the scroll
  // position: scroll: 'manual' stops the router's usual jump to the top.
  private navigateKeepingScroll(queryParams: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', scroll: 'manual' });
  }

  setView(view: View): void {
    if (view === this.view()) {
      return;
    }
    // Remember where things are now; the morph plays once the new view renders.
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const els = this.host.nativeElement.querySelectorAll('[data-flip-id]');
      this.pendingFlip = els.length ? Flip.getState(els) : null;
    }
    this.navigateKeepingScroll({ view });
  }

  /**
   * Book <-> Grid with GSAP Flip: the recipe open in the book turns into its
   * card (or the first card grows into the book), and the other cards rise in.
   * Only transforms and opacity are animated, so nothing below jumps.
   */
  private playFlip(state: ReturnType<typeof Flip.getState>): void {
    const targets = this.host.nativeElement.querySelectorAll('[data-flip-id]');
    Flip.from(state, {
      targets,
      duration: 0.7,
      ease: 'power3.inOut',
      scale: true,
      onEnter: els =>
        gsap.fromTo(els, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, delay: 0.15, stagger: 0.04, ease: 'power2.out' }),
    });
  }

  /** The book reached the end of this results page: load the next/previous one. */
  onBookPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.navigateKeepingScroll({ page });
    }
  }

  // Apply the hero's search: update the URL and let the subscription above fetch.
  // Like before, a new search starts on its default view (the filmstrip).
  search(q: RecipeSearch): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ingredient: q.ingredient || null,
        tag: q.tag || null,
        max_minutes: q.maxMinutes ?? null,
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
    // Stay on the page and bring the list's heading into view (the hero and
    // photo section are above it).
    this.navigateKeepingScroll({ page });
    document.getElementById('results-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
