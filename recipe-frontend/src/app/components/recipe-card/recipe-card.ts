import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { StarRating } from '../star-rating/star-rating';
import { Icon } from '../icon/icon';
import { Tilt } from '../../directives/tilt';
import { Recipe, averageRating } from '../../models/recipe';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';
import { formatMinutes } from '../../utils/text';

const MAX_CARD_TAGS = 3;

// Recipe summary card used on the home page and the recipe list.
// The whole card links to the recipe; tag chips stay separately clickable.
@Component({
  selector: 'app-recipe-card',
  imports: [RouterLink, DecimalPipe, StarRating, Icon, Tilt],
  templateUrl: './recipe-card.html',
  styles: `
    .card-body {
      padding: 20px;
    }

    .rc-title {
      margin-bottom: 8px;
      font-size: 1.125rem;
      font-weight: 500;
      line-height: 1.3;
    }
  `,
})
export class RecipeCard {
  recipe = input.required<Recipe>();
  // Heading level for the name, so it fits the page's outline (h2 by default).
  headingLevel = input<2 | 3>(2);

  rating = computed(() => averageRating(this.recipe().reviews));
  tags = computed(() => meaningfulTags(this.recipe().tags).slice(0, MAX_CARD_TAGS));
  time = computed(() => formatMinutes(this.recipe().minutes));

  readonly tagLabel = tagLabel;
}
