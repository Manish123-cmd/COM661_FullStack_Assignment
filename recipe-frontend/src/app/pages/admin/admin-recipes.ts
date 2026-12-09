import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { Icon } from '../../components/icon/icon';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { ConfirmDialog } from '../../components/confirm-dialog/confirm-dialog';
import { AdminService } from '../../services/admin.service';
import { ToastService } from '../../services/toast.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, RecipePage, averageRating } from '../../models/recipe';
import { formatMinutes, titleCase } from '../../utils/text';
import { AdminAccess } from './admin-access';
import { AdminPager } from './admin-pager';

const LIMIT = 20;

/** Recipe ids whose photo failed to load, remembered so we don't ask again. */
const missingPhotos = new Set<number>();

/**
 * Admin recipe list: GET /admin/recipes with the same filters as the public
 * list (ingredient, tag, max_minutes, page), all kept in the URL. Each row
 * links to the recipe, its edit form, and a confirmed DELETE.
 */
@Component({
  selector: 'app-admin-recipes',
  imports: [RouterLink, FormsModule, DecimalPipe, Icon, EmptyState, ErrorState, ConfirmDialog, AdminPager],
  templateUrl: './admin-recipes.html',
  styleUrls: ['./admin-shared.css', './admin-recipes.css'],
})
export class AdminRecipes {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private admin = inject(AdminService);
  private toast = inject(ToastService);
  private access = inject(AdminAccess);
  private destroyRef = inject(DestroyRef);

  // Filter form (copied from the URL on every navigation)
  ingredient = '';
  tag = '';
  maxMinutes: number | null = null;

  page = signal(1);
  total = signal(0);
  recipes = signal<Recipe[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  hasFilters = signal(false);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / LIMIT)));
  first = computed(() => (this.page() - 1) * LIMIT + 1);
  last = computed(() => this.first() + this.recipes().length - 1);
  readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);

  rows = computed(() =>
    this.recipes().map(r => ({
      recipe: r,
      name: titleCase(r.name),
      rating: averageRating(r.reviews),
      time: formatMinutes(r.minutes),
    })),
  );

  // Delete confirmation
  pending = signal<{ id: number; name: string; reviews: number } | null>(null);
  deleting = signal(false);
  deleteError = signal<string | null>(null);

  protected missing = signal(new Set(missingPhotos));
  private reload$ = new Subject<void>();

  constructor() {
    combineLatest([this.route.queryParamMap, this.reload$.pipe(startWith(undefined))])
      .pipe(
        map(([params]) => {
          const max = params.get('max_minutes');
          const page = Number(params.get('page')) || 1;
          this.ingredient = params.get('ingredient') ?? '';
          this.tag = params.get('tag') ?? '';
          this.maxMinutes = max === null || max === '' ? null : Number(max);
          this.page.set(page);
          this.hasFilters.set(!!(this.ingredient || this.tag || this.maxMinutes !== null));
          this.loading.set(true);
          this.error.set(null);
          return { ingredient: this.ingredient, tag: this.tag, max_minutes: this.maxMinutes, page, limit: LIMIT };
        }),
        switchMap(filters =>
          this.admin.getAdminRecipes(filters).pipe(
            map(result => ({ result, err: null as unknown })),
            catchError(err => of({ result: null as RecipePage | null, err })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, err }) => {
        this.loading.set(false);
        if (result) {
          this.recipes.set(result.recipes);
          this.total.set(result.total);
        } else if (!this.access.check(err)) {
          this.error.set(apiErrorMessage(err));
        }
      });
  }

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

  clear(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  goTo(page: number): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }

  retry(): void {
    this.reload$.next();
  }

  photoMissing(id: number): void {
    missingPhotos.add(id);
    this.missing.set(new Set(missingPhotos));
  }

  askDelete(r: Recipe): void {
    this.deleteError.set(null);
    this.pending.set({ id: r.recipe_id, name: titleCase(r.name), reviews: r.reviews.length });
  }

  confirmDelete(): void {
    const target = this.pending();
    if (!target) {
      return;
    }
    this.deleting.set(true);
    this.admin.deleteRecipe(target.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pending.set(null);
        this.recipes.update(list => list.filter(r => r.recipe_id !== target.id));
        this.total.update(t => t - 1);
        this.toast.success(`Deleted “${target.name}”.`);
        // Emptied the last page: step back one.
        if (this.recipes().length === 0 && this.page() > 1) {
          this.goTo(this.page() - 1);
        }
      },
      error: err => {
        this.deleting.set(false);
        if (this.access.check(err)) {
          this.pending.set(null);
        } else {
          this.deleteError.set(apiErrorMessage(err));
        }
      },
    });
  }

  cancelDelete(): void {
    this.pending.set(null);
  }
}
