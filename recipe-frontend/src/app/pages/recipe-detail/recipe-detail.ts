import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe, DecimalPipe, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, of, switchMap, tap } from 'rxjs';

import { RecipeService } from '../../services/recipe.service';
import { apiErrorMessage } from '../../services/api-error';
import { Recipe, averageRating } from '../../models/recipe';

@Component({
  selector: 'app-recipe-detail',
  imports: [RouterLink, DatePipe, DecimalPipe],
  templateUrl: './recipe-detail.html',
})
export class RecipeDetail {
  private route = inject(ActivatedRoute);
  private recipeService = inject(RecipeService);
  private location = inject(Location);

  recipe = signal<Recipe | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  notFound = signal(false);

  avgRating = computed(() => averageRating(this.recipe()?.reviews));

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

  constructor() {
    this.route.paramMap
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
          this.notFound.set(false);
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
      });
  }

  back(): void {
    this.location.back();
  }

  stars(rating: number): string {
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }
}
