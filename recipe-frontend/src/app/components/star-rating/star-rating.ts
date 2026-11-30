import {
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

// Star rating in two modes:
//
// Display (default):  <app-star-rating [rating]="4.3" />
//   Shows partly filled stars; screen readers hear "Rated 4.3 out of 5".
//
// Interactive:        <app-star-rating interactive formControlName="rating" labelledBy="..." />
//   A form control (ControlValueAccessor) with value 0 (none) or 1-5.
//   Follows the ARIA radio group pattern: Tab focuses the group, arrow keys /
//   Home / End change the rating, Space/Enter or a click picks a star.
@Component({
  selector: 'app-star-rating',
  templateUrl: './star-rating.html',
  styleUrl: './star-rating.css',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => StarRating), multi: true },
  ],
})
export class StarRating implements ControlValueAccessor {
  // Display mode
  rating = input<number | null>(null);

  interactive = input(false, { transform: (value: boolean | '') => value !== false });
  size = input<'sm' | 'md' | 'lg'>('md');
  // Interactive mode: id of the visible label for the group.
  labelledBy = input<string | null>(null);

  readonly stars = [1, 2, 3, 4, 5];

  // ----- Display mode -----
  fillPercent = computed(() => (Math.max(0, Math.min(5, this.rating() ?? 0)) / 5) * 100);
  displayLabel = computed(() => {
    const rating = this.rating();
    return rating === null ? 'Not rated yet' : `Rated ${+rating.toFixed(1)} out of 5`;
  });

  // ----- Interactive mode -----
  value = signal(0);
  hover = signal(0);
  disabled = signal(false);
  // Stars to draw as filled: the hovered star while hovering, else the value.
  shown = computed(() => this.hover() || this.value());

  private buttons = viewChildren<ElementRef<HTMLButtonElement>>('star');
  private onChange: (value: number) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    this.value.set(Number(value) || 0);
  }

  registerOnChange(fn: (value: number) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  select(rating: number): void {
    if (this.disabled()) {
      return;
    }
    this.value.set(rating);
    this.onChange(rating);
  }

  onKeydown(event: KeyboardEvent): void {
    const current = this.value();
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = Math.min(5, current + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = Math.max(1, current - 1);
        break;
      case 'Home':
        next = 1;
        break;
      case 'End':
        next = 5;
        break;
    }
    if (next === null) {
      return;
    }
    event.preventDefault();
    this.select(next);
    this.buttons()[next - 1]?.nativeElement.focus();
  }

  // Roving tabindex: only the checked star (or the first, if none) is in the Tab order.
  tabIndexFor(star: number): number {
    const value = this.value();
    return (value === 0 ? star === 1 : star === value) ? 0 : -1;
  }

  // Mark as touched only when focus leaves the whole group, not between stars.
  onFocusOut(event: FocusEvent): void {
    const group = event.currentTarget as HTMLElement;
    if (!group.contains(event.relatedTarget as Node | null)) {
      this.onTouched();
    }
  }
}
