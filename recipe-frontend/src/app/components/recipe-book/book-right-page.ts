import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../icon/icon';

import { Recipe } from '../../models/recipe';
import { methodSteps, reviewQuote } from './book-text';

const STEPS_WITH_PHOTO = 3;

/**
 * Right page of a spread: the method and a short quote from a review.
 * `image` is optional: recipes with a photo (see utils/recipe-photo) show it
 * above the method, and then fewer steps fit on the page.
 */
@Component({
  selector: 'app-book-right-page',
  imports: [RouterLink, Icon],
  styleUrl: './book-page.css',
  template: `
    <div class="bp bp-right" [class.has-photo]="!!image()">
      @if (image(); as src) {
        <figure class="bp-photo">
          <img [src]="src" alt="" loading="lazy" decoding="async">
        </figure>
      }

      <p class="bp-label">Method</p>
      <ol class="bp-steps">
        @for (step of steps().shown; track $index) {
          <li><span class="bp-step-text">{{ step }}</span></li>
        }
      </ol>
      @if (steps().more) {
        <p class="bp-more">… {{ steps().more }} more {{ steps().more === 1 ? 'step' : 'steps' }}</p>
      }

      @if (quote(); as q) {
        <blockquote class="bp-quote">
          <p>“{{ q.text }}”</p>
          <footer>— {{ q.by }}</footer>
        </blockquote>
      }

      <div class="bp-foot">
        <a class="bp-open" [routerLink]="['/recipes', recipe().recipe_id]">Open recipe <app-icon name="arrow-right" [size]="14" /></a>
        <span class="bp-num">{{ pageNumber() }}</span>
      </div>
    </div>
  `,
})
export class BookRightPage {
  recipe = input.required<Recipe>();
  pageNumber = input.required<number>();
  /** Optional photo shown above the method (e.g. 'images/recipes/326416.webp'). */
  image = input<string | null>(null);

  steps = computed(() => methodSteps(this.recipe(), this.image() ? STEPS_WITH_PHOTO : undefined));
  quote = computed(() => reviewQuote(this.recipe()));
}
