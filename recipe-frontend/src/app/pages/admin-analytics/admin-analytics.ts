import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { CountUp } from '../../directives/count-up';
import { AdminAccess } from '../admin/admin-access';
import { ErrorState } from '../../components/states/error-state';
import { AdminService } from '../../services/admin.service';
import { apiErrorMessage } from '../../services/api-error';
import { Analytics, RecipeRating } from '../../models/admin';
import { HIDDEN_TAGS, tagLabel } from '../../config/hidden-tags';

const TOP_TAG_COUNT = 15;

type SortKey = 'name' | 'rating' | 'count';

// Admin overview for GET /admin/analytics: totals, ratings per recipe, top tags.
@Component({
  selector: 'app-admin-analytics',
  imports: [RouterLink, DecimalPipe, ErrorState, CountUp],
  templateUrl: './admin-analytics.html',
  styleUrls: ['../admin/admin-shared.css', './admin-analytics.css'],
})
export class AdminAnalytics {
  private adminService = inject(AdminService);
  private destroyRef = inject(DestroyRef);
  private access = inject(AdminAccess);

  data = signal<Analytics | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  // Rating table order: any column, either way; unrated recipes always go to the bottom.
  sortKey = signal<SortKey>('rating');
  sortDirection = signal<'desc' | 'asc'>('desc');

  sortedRatings = computed(() => {
    const key = this.sortKey();
    const dir = this.sortDirection();
    const rows = [...(this.data()?.recipe_ratings ?? [])];
    if (key === 'rating') {
      return rows.sort((a, b) => compareRatings(a, b, dir));
    }
    const sign = dir === 'desc' ? -1 : 1;
    return rows.sort((a, b) =>
      key === 'name'
        ? sign * a.name.localeCompare(b.name)
        : sign * (a.rated_reviews - b.rated_reviews) || a.name.localeCompare(b.name),
    );
  });

  // The backend already sorts tags by recipe_count (highest first).
  // Structural tags ("preparation", "course", ...) are on nearly every recipe, so skip them.
  topTags = computed(() =>
    (this.data()?.tag_summary ?? [])
      .filter(t => !HIDDEN_TAGS.has(t.tag.toLowerCase()))
      .slice(0, TOP_TAG_COUNT),
  );
  readonly tagLabel = tagLabel;
  maxTagCount = computed(() => this.topTags()[0]?.recipe_count ?? 1);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.adminService
      .getAnalytics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.data.set(data);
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

  /** Click a column header: sort by it, or flip the order if it is already the sort. */
  sortBy(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDirection.update(direction => (direction === 'desc' ? 'asc' : 'desc'));
    } else {
      this.sortKey.set(key);
      this.sortDirection.set(key === 'name' ? 'asc' : 'desc');
    }
  }

  ariaSort(key: SortKey): string | null {
    return this.sortKey() === key ? (this.sortDirection() === 'desc' ? 'descending' : 'ascending') : null;
  }
}

function compareRatings(a: RecipeRating, b: RecipeRating, direction: 'desc' | 'asc'): number {
  if (a.average_rating === null || b.average_rating === null) {
    if (a.average_rating === b.average_rating) {
      return a.name.localeCompare(b.name);
    }
    return a.average_rating === null ? 1 : -1;
  }
  const byRating = (a.average_rating - b.average_rating) * (direction === 'desc' ? -1 : 1);
  // Ties: more ratings first, then alphabetical.
  return byRating || b.rated_reviews - a.rated_reviews || a.name.localeCompare(b.name);
}
