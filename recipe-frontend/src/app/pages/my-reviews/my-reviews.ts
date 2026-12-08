import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Reveal } from '../../directives/reveal';
import { ReviewCard } from '../../components/review-card/review-card';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { ReviewService } from '../../services/review.service';
import { apiErrorMessage } from '../../services/api-error';
import { Review } from '../../models/recipe';
import { MyReview } from '../../models/review';

// Every review the logged-in user has written (GET /user/reviews).
@Component({
  selector: 'app-my-reviews',
  imports: [RouterLink, Reveal, ReviewCard, EmptyState, ErrorState],
  templateUrl: './my-reviews.html',
})
export class MyReviews {
  private reviewService = inject(ReviewService);
  private destroyRef = inject(DestroyRef);

  items = signal<MyReview[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  // Newest first
  sortedItems = computed(() =>
    [...this.items()].sort(
      (a, b) => new Date(b.review.date).getTime() - new Date(a.review.date).getTime(),
    ),
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.reviewService
      .getMyReviews()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.items.set(response.reviews);
          this.loading.set(false);
        },
        error: err => {
          this.error.set(apiErrorMessage(err));
          this.loading.set(false);
        },
      });
  }

  onReviewUpdated(updated: Review): void {
    this.items.update(items =>
      items.map(item =>
        item.review.review_id === updated.review_id ? { ...item, review: updated } : item,
      ),
    );
  }

  onReviewDeleted(reviewId: string): void {
    this.items.update(items => items.filter(item => item.review.review_id !== reviewId));
  }
}
