import { Component, OnInit, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ReviewInput } from '../../models/review';

// Gives each form on the page its own element ids (several can be open at once).
let nextId = 0;

// Rating (1-5 stars) + comment form, used both to add and to edit a review.
@Component({
  selector: 'app-review-form',
  imports: [ReactiveFormsModule],
  templateUrl: './review-form.html',
})
export class ReviewForm implements OnInit {
  private fb = inject(FormBuilder);

  // Values to prefill when editing.
  initial = input<ReviewInput | null>(null);
  submitLabel = input('Post review');
  saving = input(false);
  showCancel = input(false);

  submitted = output<ReviewInput>();
  cancelled = output<void>();

  readonly id = `review-form-${nextId++}`;
  readonly ratings = [1, 2, 3, 4, 5];

  form = this.fb.nonNullable.group({
    // 0 means "no stars chosen yet".
    rating: [0, [Validators.min(1), Validators.max(5)]],
    // pattern(/\S/): at least one non-space character (the backend trims the comment).
    comment: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  ngOnInit(): void {
    const initial = this.initial();
    if (initial) {
      this.form.setValue({ rating: initial.rating, comment: initial.comment });
    }
  }

  setRating(rating: number): void {
    const control = this.form.controls.rating;
    control.setValue(rating);
    control.markAsTouched();
  }

  invalid(name: 'rating' | 'comment'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { rating, comment } = this.form.getRawValue();
    // The backend only accepts a JSON integer for rating.
    this.submitted.emit({ rating: Number(rating), comment: comment.trim() });
  }

  // Called by the parent after a new review was posted successfully.
  reset(): void {
    this.form.reset();
  }
}
