import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { ConfirmDialog } from '../../components/confirm-dialog/confirm-dialog';
import { Icon } from '../../components/icon/icon';
import { AdminService } from '../../services/admin.service';
import { ToastService } from '../../services/toast.service';
import { apiErrorMessage } from '../../services/api-error';
import { decodeEntities } from '../../pipes/decode-entities.pipe';
import { Recipe } from '../../models/recipe';
import { titleCase } from '../../utils/text';
import { AdminAccess } from './admin-access';
import { AdminPager } from './admin-pager';

const PAGE_SIZE = 20;
const API_LIMIT = 50;        // backend maximum for ?limit=
const MAX_API_PAGES = 20;    // safety cap: 1,000 recipes
const LONG_COMMENT = 240;    // longer comments start collapsed

type Source = 'all' | 'app' | 'food';

interface ReviewRow {
  key: string;
  recipeId: number;
  recipeName: string;
  reviewId: string;
  app: boolean;
  author: string;
  rating: number | null;
  comment: string;
  date: Date | null;
}

/**
 * Review moderation. There is no "all reviews" endpoint, so every recipe is
 * read with GET /admin/recipes (50 per request) and their reviews are listed
 * together, newest first, filtered and paged here. Remove uses
 * DELETE /admin/recipes/<id>/reviews/<review_id>.
 */
@Component({
  selector: 'app-admin-reviews',
  imports: [RouterLink, DatePipe, DecimalPipe, EmptyState, ErrorState, ConfirmDialog, Icon, AdminPager],
  templateUrl: './admin-reviews.html',
  styleUrls: ['./admin-shared.css', './admin-reviews.css'],
})
export class AdminReviews {
  private admin = inject(AdminService);
  private toast = inject(ToastService);
  private access = inject(AdminAccess);
  private destroyRef = inject(DestroyRef);

  loading = signal(true);
  error = signal<string | null>(null);
  private all = signal<ReviewRow[]>([]);

  // Filters
  source = signal<Source>('all');
  rating = signal(0);          // 0 = any
  query = signal('');
  page = signal(1);
  expanded = signal(new Set<string>());
  readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);
  readonly longComment = LONG_COMMENT;

  filtered = computed(() => {
    const source = this.source();
    const rating = this.rating();
    const q = this.query().trim().toLowerCase();
    return this.all().filter(
      r =>
        (source === 'all' || (source === 'app') === r.app) &&
        (!rating || r.rating === rating) &&
        (!q || r.comment.toLowerCase().includes(q)),
    );
  });
  pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  shown = computed(() => {
    const start = (Math.min(this.page(), this.pages()) - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  first = computed(() => (Math.min(this.page(), this.pages()) - 1) * PAGE_SIZE + 1);
  hasFilters = computed(() => this.source() !== 'all' || !!this.rating() || !!this.query().trim());
  totals = computed(() => ({
    all: this.all().length,
    app: this.all().filter(r => r.app).length,
  }));

  // Remove confirmation
  pending = signal<ReviewRow | null>(null);
  removing = signal(false);
  removeError = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.admin
      .getAdminRecipes({ page: 1, limit: API_LIMIT })
      .pipe(
        switchMap(first => {
          const pages = Math.min(MAX_API_PAGES, Math.ceil(first.total / API_LIMIT));
          if (pages <= 1) {
            return of(first.recipes);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.admin.getAdminRecipes({ page: i + 2, limit: API_LIMIT }),
          );
          return forkJoin(rest).pipe(map(more => [first, ...more].flatMap(p => p.recipes)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: recipes => {
          this.all.set(toRows(recipes));
          this.loading.set(false);
        },
        error: err => {
          this.loading.set(false);
          if (!this.access.check(err)) {
            this.error.set(apiErrorMessage(err));
          }
        },
      });
  }

  setSource(value: string): void {
    this.source.set(value as Source);
    this.page.set(1);
  }

  setRating(value: string): void {
    this.rating.set(Number(value));
    this.page.set(1);
  }

  setQuery(value: string): void {
    this.query.set(value);
    this.page.set(1);
  }

  clear(): void {
    this.source.set('all');
    this.rating.set(0);
    this.query.set('');
    this.page.set(1);
  }

  goTo(page: number): void {
    this.page.set(page);
    document.querySelector('.ad-head')?.scrollIntoView({ block: 'start' });
  }

  toggle(row: ReviewRow): void {
    this.expanded.update(set => {
      const next = new Set(set);
      if (!next.delete(row.key)) {
        next.add(row.key);
      }
      return next;
    });
  }

  askRemove(row: ReviewRow): void {
    this.removeError.set(null);
    this.pending.set(row);
  }

  confirmRemove(): void {
    const row = this.pending();
    if (!row) {
      return;
    }
    this.removing.set(true);
    this.admin.deleteReview(row.recipeId, row.reviewId).subscribe({
      next: () => {
        this.removing.set(false);
        this.pending.set(null);
        this.all.update(list => list.filter(r => r.key !== row.key));
        this.toast.success(`Removed a review of “${row.recipeName}”.`);
      },
      error: err => {
        this.removing.set(false);
        if (this.access.check(err)) {
          this.pending.set(null);
        } else {
          this.removeError.set(apiErrorMessage(err));
        }
      },
    });
  }

  cancelRemove(): void {
    this.pending.set(null);
  }
}

/** Every review of every recipe, newest first. */
function toRows(recipes: Recipe[]): ReviewRow[] {
  const rows = recipes.flatMap(recipe =>
    (recipe.reviews ?? []).map(review => {
      const app = review.source === 'application';
      const time = review.date ? Date.parse(review.date) : NaN;
      return {
        key: `${recipe.recipe_id}/${review.review_id}`,
        recipeId: recipe.recipe_id,
        recipeName: titleCase(recipe.name),
        reviewId: review.review_id,
        app,
        author: app ? (review.username ?? 'App user') : 'food.com',
        rating: typeof review.rating === 'number' && review.rating >= 1 && review.rating <= 5 ? review.rating : null,
        comment: decodeEntities(review.comment ?? '').trim(),
        date: Number.isNaN(time) ? null : new Date(time),
      };
    }),
  );
  return rows.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
}
