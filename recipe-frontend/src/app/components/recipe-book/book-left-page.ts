import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../icon/icon';

import { Recipe } from '../../models/recipe';
import { ingredientList, metaLine, ratingLine, splitTitle } from './book-text';

/** Left page of a spread: the recipe's name, rating and ingredients. */
@Component({
  selector: 'app-book-left-page',
  imports: [RouterLink, Icon],
  styleUrl: './book-page.css',
  template: `
    <div class="bp bp-left">
      <p class="bp-meta">{{ meta() }}</p>
      <h2 class="bp-title">{{ title().main }}@if (title().tail) {<br><span class="bp-title-tail">{{ title().tail }}</span>}</h2>
      <p class="bp-rating">{{ rating() }}</p>

      <p class="bp-label">You will need</p>
      <ul class="bp-ingredients" [class.two-columns]="ingredients().twoColumns">
        @for (item of ingredients().shown; track $index) {
          <li>{{ item }}</li>
        }
      </ul>
      @if (ingredients().more) {
        <p class="bp-more">+ {{ ingredients().more }} more</p>
      }

      <div class="bp-foot">
        <span class="bp-num">{{ pageNumber() }}</span>
        <a class="bp-open" [routerLink]="['/recipes', recipe().recipe_id]">Open recipe <app-icon name="arrow-right" [size]="14" /></a>
      </div>
    </div>
  `,
})
export class BookLeftPage {
  recipe = input.required<Recipe>();
  /** Position of the recipe in the full results (1-based). */
  number = input.required<number>();
  pageNumber = input.required<number>();

  meta = computed(() => metaLine(this.recipe(), this.number()));
  title = computed(() => splitTitle(this.recipe().name));
  rating = computed(() => ratingLine(this.recipe()));
  ingredients = computed(() => ingredientList(this.recipe()));
}
