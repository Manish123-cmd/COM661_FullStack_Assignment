import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { Reveal } from '../../directives/reveal';
import { ErrorState } from '../../components/states/error-state';
import { AdminService } from '../../services/admin.service';
import { apiErrorMessage } from '../../services/api-error';
import { Analytics, RecipeRating } from '../../models/admin';
import { HIDDEN_TAGS, tagLabel } from '../../config/hidden-tags';

const TOP_TAG_COUNT = 15;

// Admin dashboard for GET /admin/analytics.
@Component({
  selector: 'app-admin-analytics',
  imports: [RouterLink, DecimalPipe, ErrorState, Reveal],
  templateUrl: './admin-analytics.html',
})
export class AdminAnalytics {
  private adminService = inject(AdminService);
  private destroyRef = inject(DestroyRef);

  data = signal<Analytics | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  // Rating table order; unrated recipes always go to the bottom.
  sortDirection = signal<'desc' | 'asc'>('desc');

  sortedRatings = computed(() =>
    [...(this.data()?.recipe_ratings ?? [])].sort((a, b) =>
      compareRatings(a, b, this.sortDirection()),
    ),
  );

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
          this.error.set(apiErrorMessage(err));
          this.loading.set(false);
        },
      });
  }

  toggleSort(): void {
    this.sortDirection.update(direction => (direction === 'desc' ? 'asc' : 'desc'));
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
