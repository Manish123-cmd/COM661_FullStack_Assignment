import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, finalize, map, of, switchMap } from 'rxjs';

import { EmptyState } from '../../components/states/empty-state';
import { ErrorState } from '../../components/states/error-state';
import { AdminService } from '../../services/admin.service';
import { RecipeService } from '../../services/recipe.service';
import { ToastService } from '../../services/toast.service';
import { apiErrorMessage } from '../../services/api-error';
import { Nutrition, Recipe } from '../../models/recipe';
import { RecipeInput } from '../../models/admin';
import { AdminAccess } from '../admin/admin-access';
import { titleCase } from '../../utils/text';

// The 7 nutrition values the backend stores, in display order.
const NUTRITION_FIELDS: { key: keyof Nutrition; label: string; unit: string }[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'total_fat_pdv', label: 'Total fat', unit: '% DV' },
  { key: 'saturated_fat_pdv', label: 'Saturated fat', unit: '% DV' },
  { key: 'sugar_pdv', label: 'Sugar', unit: '% DV' },
  { key: 'sodium_pdv', label: 'Sodium', unit: '% DV' },
  { key: 'protein_pdv', label: 'Protein', unit: '% DV' },
  { key: 'carbohydrates_pdv', label: 'Carbohydrates', unit: '% DV' },
];

// The backend rejects 2.5 for recipe_id and minutes, so only allow whole numbers.
const wholeNumber: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  control.value === null || Number.isInteger(control.value) ? null : { wholeNumber: true };

// At least one non-space character (the backend rejects blank strings).
const notBlank = Validators.pattern(/\S/);

// One form for both routes:
//   admin/recipes/new        -> POST /admin/recipes
//   admin/recipes/:id/edit   -> PUT  /admin/recipes/:id (prefilled from GET /guest/recipes/:id)
@Component({
  selector: 'app-recipe-form',
  imports: [ReactiveFormsModule, RouterLink, EmptyState, ErrorState],
  templateUrl: './recipe-form.html',
  styleUrls: ['../admin/admin-shared.css', './recipe-form.css'],
})
export class RecipeForm {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private recipeService = inject(RecipeService);
  private adminService = inject(AdminService);
  private toast = inject(ToastService);
  private access = inject(AdminAccess);

  readonly nutritionFields = NUTRITION_FIELDS;

  // null when creating a new recipe
  readonly editId: number | null;

  loading = signal(false);
  loadError = signal<string | null>(null);
  notFound = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);

  form = this.fb.group({
    recipe_id: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      wholeNumber,
    ]),
    name: this.fb.nonNullable.control('', [Validators.required, notBlank]),
    minutes: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0),
      wholeNumber,
    ]),
    ingredients: this.fb.array([this.itemControl()]),
    steps: this.fb.array([this.itemControl()]),
    // Comma-separated in the form, sent as an array.
    tags: this.fb.nonNullable.control(''),
    nutrition: this.fb.group({
      calories: this.nutritionControl(),
      total_fat_pdv: this.nutritionControl(),
      saturated_fat_pdv: this.nutritionControl(),
      sugar_pdv: this.nutritionControl(),
      sodium_pdv: this.nutritionControl(),
      protein_pdv: this.nutritionControl(),
      carbohydrates_pdv: this.nutritionControl(),
    }),
  });

  readonly ingredients = this.form.controls.ingredients;
  readonly steps = this.form.controls.steps;

  constructor() {
    const idParam = this.route.snapshot.paramMap.get('id');
    this.editId = idParam === null ? null : Number(idParam);

    if (this.editId === null) {
      this.suggestNextId();
    } else {
      // recipe_id cannot change when editing; a disabled control is not validated.
      this.form.controls.recipe_id.disable();
      this.loadRecipe(this.editId);
    }
  }

  addItem(array: FormArray<FormControl<string>>): void {
    array.push(this.itemControl());
  }

  removeItem(array: FormArray<FormControl<string>>, index: number): void {
    if (array.length > 1) {
      array.removeAt(index);
    }
  }

  // True when a control should show Bootstrap's is-invalid style.
  invalid(control: AbstractControl | null): boolean {
    return !!control && control.invalid && control.touched;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Please fix the highlighted fields.');
      return;
    }

    const value = this.form.getRawValue();
    // Every number goes through Number(): the backend needs JSON numbers.
    const recipe: RecipeInput = {
      name: value.name.trim(),
      minutes: Number(value.minutes),
      ingredients: value.ingredients.map(item => item.trim()),
      steps: value.steps.map(item => item.trim()),
      tags: splitTags(value.tags),
      nutrition: Object.fromEntries(
        NUTRITION_FIELDS.map(field => [field.key, Number(value.nutrition[field.key])]),
      ) as unknown as Nutrition,
    };

    const editId = this.editId;
    const request: Observable<number> =
      editId === null
        ? this.adminService
            .createRecipe({ recipe_id: Number(value.recipe_id), ...recipe })
            .pipe(map(response => response.recipe_id))
        : this.adminService.updateRecipe(editId, recipe).pipe(map(() => editId));

    this.saving.set(true);
    this.error.set(null);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      // Back to the admin list, with the name in the message.
      next: () => {
        this.toast.success(`${editId === null ? 'Created' : 'Saved'} “${titleCase(recipe.name)}”.`);
        this.router.navigate(['/admin/recipes']);
      },
      error: err => {
        if (!this.access.check(err)) {
          this.error.set(apiErrorMessage(err));
        }
      },
    });
  }

  // Prefill recipe_id with (highest existing id + 1). Guest results are sorted by
  // recipe_id, so with limit=1 the last page holds the highest one.
  private suggestNextId(): void {
    this.recipeService
      .getRecipes({ page: 1, limit: 1 })
      .pipe(
        switchMap(first =>
          first.total === 0
            ? of(null)
            : this.recipeService.getRecipes({ page: first.total, limit: 1 }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: last => {
          const control = this.form.controls.recipe_id;
          // Don't overwrite an id the admin has already typed.
          if (control.value === null && !control.dirty) {
            control.setValue((last?.recipes[0]?.recipe_id ?? 0) + 1);
          }
        },
        // Not fatal: the admin can still type an id.
        error: () => {},
      });
  }

  retryLoad(): void {
    if (this.editId !== null) {
      this.loadRecipe(this.editId);
    }
  }

  private loadRecipe(recipeId: number): void {
    this.loadError.set(null);
    this.notFound.set(false);
    if (!Number.isInteger(recipeId) || recipeId < 1) {
      this.notFound.set(true);
      return;
    }
    this.loading.set(true);
    this.recipeService
      .getRecipe(recipeId)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: recipe => this.fillForm(recipe),
        error: err => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            this.notFound.set(true);
          } else {
            this.loadError.set(apiErrorMessage(err));
          }
        },
      });
  }

  private fillForm(recipe: Recipe): void {
    this.form.patchValue({
      recipe_id: recipe.recipe_id,
      name: recipe.name,
      minutes: recipe.minutes,
      tags: recipe.tags.join(', '),
      nutrition: recipe.nutrition,
    });
    this.setItems(this.ingredients, recipe.ingredients);
    this.setItems(this.steps, recipe.steps);
  }

  private setItems(array: FormArray<FormControl<string>>, items: string[]): void {
    array.clear();
    for (const item of items.length > 0 ? items : ['']) {
      array.push(this.itemControl(item));
    }
  }

  private itemControl(value = ''): FormControl<string> {
    return this.fb.nonNullable.control(value, [Validators.required, notBlank]);
  }

  private nutritionControl(): FormControl<number | null> {
    return this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]);
  }
}

// "vegetarian, quick ,, easy" -> ["vegetarian", "quick", "easy"] (duplicates removed)
function splitTags(text: string): string[] {
  const tags = text
    .split(',')
    .map(tag => tag.trim())
    .filter(tag => tag !== '');
  return [...new Set(tags)];
}
