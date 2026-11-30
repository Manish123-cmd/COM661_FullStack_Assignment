import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';

import { ReviewForm } from '../review-form/review-form';
import { StarRating } from '../star-rating/star-rating';
import { DecodeEntitiesPipe } from '../../pipes/decode-entities.pipe';
import { AdminService } from '../../services/admin.service';
import { AuthService } from '../../services/auth.service';
import { ReviewService } from '../../services/review.service';
import { ToastService } from '../../services/toast.service';
import { apiErrorMessage } from '../../services/api-error';
import { Review } from '../../models/recipe';
import { ReviewInput, isOwnReview } from '../../models/review';

// One review. If it is the current user's own review it can be edited inline
// or deleted (after an inline confirmation). Admins can also remove anyone
// else's review. The parent updates its list via the (updated) and (deleted)
// outputs. Content inside the tag is shown at the top.
@Component({
  selector: 'app-review-card',
  imports: [DatePipe, ReviewForm, StarRating, DecodeEntitiesPipe],
  templateUrl: './review-card.html',
})
export class ReviewCard {
  private auth = inject(AuthService);
  private reviewService = inject(ReviewService);
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  recipeId = input.required<number>();
  review = input.required<Review>();
  showAuthor = input(true);

  updated = output<Review>();
  deleted = output<string>();

  mine = computed(() => isOwnReview(this.review(), this.auth.currentUser()));
  // Admin moderation: every review that isn't the admin's own gets "Remove".
  // (Their own reviews keep Edit and Delete.)
  canRemove = computed(() => this.auth.isAdmin() && !this.mine());
  // For button labels: "Remove review by alice" / "... by a food.com user".
  authorName = computed(() => this.review().username ?? `a ${this.review().source} user`);
  mode = signal<'view' | 'edit' | 'confirm-delete'>('view');
  busy = signal(false);
  error = signal<string | null>(null);

  startEdit(): void {
    this.error.set(null);
    this.mode.set('edit');
  }

  askDelete(): void {
    this.error.set(null);
    this.mode.set('confirm-delete');
  }

  cancel(): void {
    this.error.set(null);
    this.mode.set('view');
  }

  save(changes: ReviewInput): void {
    this.busy.set(true);
    this.error.set(null);
    this.reviewService
      .updateReview(this.recipeId(), this.review().review_id, changes)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          // PUT returns only a message, so apply the changes locally.
          this.updated.emit({ ...this.review(), rating: changes.rating, comment: changes.comment });
          this.mode.set('view');
          this.toast.success('Review updated.');
        },
        error: err => this.error.set(apiErrorMessage(err)),
      });
  }

  confirmDelete(): void {
    const reviewId = this.review().review_id;
    const doneMessage = this.mine() ? 'Review deleted.' : 'Review removed.';
    // Own review -> user endpoint; anyone else's (admin only) -> admin endpoint.
    const request = this.mine()
      ? this.reviewService.deleteReview(this.recipeId(), reviewId)
      : this.adminService.deleteReview(this.recipeId(), reviewId);

    this.busy.set(true);
    this.error.set(null);
    request
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.deleted.emit(reviewId);
          this.toast.success(doneMessage);
        },
        error: err => this.error.set(apiErrorMessage(err)),
      });
  }
}
