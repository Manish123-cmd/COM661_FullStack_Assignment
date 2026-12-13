import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DecimalPipe, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, catchError, combineLatest, finalize, map, of, startWith, switchMap, tap } from 'rxjs';

import { ReviewCard } from '../../components/review-card/review-card';
import { ReviewForm } from '../../components/review-form/review-form';
import { AdminService } from '../../services/admin.service';
import { AuthService } from '../../services/auth.service';
import { RecipeService } from '../../services/recipe.service';
import { ReviewService } from '../../services/review.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, Review, averageRating } from '../../models/recipe';
import { ReviewInput } from '../../models/review';
import { formatMinutes } from '../../utils/text';
import { StarRating } from '../../components/star-rating/star-rating';
import { Icon } from '../../components/icon/icon';
import { Reveal } from '../../directives/reveal';
import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { ToastService } from '../../services/toast.service';
import { SeoService } from '../../services/seo.service';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';

@Component({
  selector: 'app-recipe-detail',
  imports: [RouterLink, DecimalPipe, ReviewCard, ReviewForm, StarRating, EmptyState, ErrorState, Icon, Reveal],
  templateUrl: './recipe-detail.html',
  styleUrl: './recipe-detail.css',
})
export class RecipeDetail {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private recipeService = inject(RecipeService);
  private reviewService = inject(ReviewService);
  private adminService = inject(AdminService);
  private location = inject(Location);
  private seo = inject(SeoService);
  private toast = inject(ToastService);
  protected auth = inject(AuthService);

  recipe = signal<Recipe | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  notFound = signal(false);

  // "Write a review" form state
  private addForm = viewChild<ReviewForm>('addForm');
  posting = signal(false);
  postError = signal<string | null>(null);

  // Admin "Delete recipe" state
  confirmingDelete = signal(false);
  deleting = signal(false);
  deleteError = signal<string | null>(null);

  avgRating = computed(() => averageRating(this.recipe()?.reviews));
  time = computed(() => formatMinutes(this.recipe()?.minutes ?? 0));

  // Tags: meaningful ones by default, every tag after "Show all".
  showAllTags = signal(false);
  private meaningful = computed(() => meaningfulTags(this.recipe()?.tags));
  visibleTags = computed(() => (this.showAllTags() ? (this.recipe()?.tags ?? []) : this.meaningful()));
  hiddenTagCount = computed(() => (this.recipe()?.tags.length ?? 0) - this.meaningful().length);
  readonly tagLabel = tagLabel;

  // Newest reviews first (handles both ISO and HTTP-style date strings).
  sortedReviews = computed(() =>
    [...(this.recipe()?.reviews ?? [])].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    ),
  );

  // Nutrition values in a fixed, readable order.
  nutritionRows = computed(() => {
    const n = this.recipe()?.nutrition;
    if (!n) {
      return [];
    }
    return [
      { label: 'Calories', value: n.calories, unit: 'kcal' },
      { label: 'Total fat', value: n.total_fat_pdv, unit: '% DV' },
      { label: 'Saturated fat', value: n.saturated_fat_pdv, unit: '% DV' },
      { label: 'Sugar', value: n.sugar_pdv, unit: '% DV' },
      { label: 'Sodium', value: n.sodium_pdv, unit: '% DV' },
      { label: 'Protein', value: n.protein_pdv, unit: '% DV' },
      { label: 'Carbohydrates', value: n.carbohydrates_pdv, unit: '% DV' },
    ];
  });

  // "Try again" after a load error.
  private reload$ = new Subject<void>();

  constructor() {
    combineLatest([this.route.paramMap, this.reload$.pipe(startWith(undefined))])
      .pipe(
        map(([params]) => params),
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
          this.notFound.set(false);
          this.confirmingDelete.set(false);
          this.deleteError.set(null);
          this.postError.set(null);
          this.showAllTags.set(false);
        }),
        switchMap(params => {
          const id = Number(params.get('id'));
          if (!Number.isInteger(id) || id < 1) {
            this.notFound.set(true);
            return of(null);
          }
          return this.recipeService.getRecipe(id).pipe(
            catchError(err => {
              if (err instanceof HttpErrorResponse && err.status === 404) {
                this.notFound.set(true);
              } else {
                this.error.set(apiErrorMessage(err));
              }
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(recipe => {
        this.recipe.set(recipe);
        this.loading.set(false);
        if (recipe) {
          // Title, description, canonical, og:* and schema.org JSON-LD for this recipe.
          this.seo.applyRecipe(recipe);
        } else if (this.notFound()) {
          this.seo.markNotFound();
        }
      });

    // The JSON-LD describes this recipe only: remove it when leaving the page.
    inject(DestroyRef).onDestroy(() => this.seo.removeRecipeJsonLd());
  }

  // Go back within the app; if the page was opened directly (no earlier page
  // in this app), go to the recipe list instead of leaving the site.
  back(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
    } else {
      this.router.navigate(['/recipes']);
    }
  }

  retry(): void {
    this.reload$.next();
  }

  // Current page, so the login page can send the user back here.
  currentUrl(): string {
    return this.router.url;
  }

  addReview(input: ReviewInput): void {
    const recipe = this.recipe();
    if (!recipe) {
      return;
    }
    this.posting.set(true);
    this.postError.set(null);
    this.reviewService
      .addReview(recipe.recipe_id, input)
      .pipe(finalize(() => this.posting.set(false)))
      .subscribe({
        next: response => {
          this.setReviews(reviews => [...reviews, response.review]);
          this.addForm()?.reset();
          this.toast.success('Thanks! Your review was posted.');
        },
        error: err => this.postError.set(apiErrorMessage(err)),
      });
  }

  askDeleteRecipe(): void {
    this.deleteError.set(null);
    this.confirmingDelete.set(true);
  }

  // Admin: DELETE /admin/recipes/<id>, then back to the list.
  deleteRecipe(): void {
    const recipe = this.recipe();
    if (!recipe) {
      return;
    }
    this.deleting.set(true);
    this.deleteError.set(null);
    this.adminService
      .deleteRecipe(recipe.recipe_id)
      .pipe(finalize(() => this.deleting.set(false)))
      .subscribe({
        next: () => {
          this.toast.success('Recipe deleted.');
          this.router.navigate(['/recipes']);
        },
        error: err => this.deleteError.set(apiErrorMessage(err)),
      });
  }

  onReviewUpdated(updated: Review): void {
    this.setReviews(reviews =>
      reviews.map(r => (r.review_id === updated.review_id ? updated : r)),
    );
  }

  onReviewDeleted(reviewId: string): void {
    this.setReviews(reviews => reviews.filter(r => r.review_id !== reviewId));
  }

  // Change the review list in place; the average rating and order recompute.
  private setReviews(change: (reviews: Review[]) => Review[]): void {
    this.recipe.update(r => (r ? { ...r, reviews: change(r.reviews) } : r));
  }
}
