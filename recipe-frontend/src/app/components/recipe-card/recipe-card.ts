import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { StarRating } from '../star-rating/star-rating';
import { Icon } from '../icon/icon';
import { Tilt } from '../../directives/tilt';
import { Recipe, averageRating } from '../../models/recipe';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';
import { formatMinutes } from '../../utils/text';
import { photoUrl } from '../../utils/recipe-photo';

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

    .rc-photo {
      display: block;
      aspect-ratio: 3 / 2;
      overflow: hidden;
      border-radius: inherit;
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
      background: var(--rf-raised);
    }

    .rc-photo img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* No photo yet: a quiet tile with an icon, same size, so rows line up */
    .rc-photo-empty {
      display: grid;
      place-items: center;
      color: var(--rf-muted);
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
  // Show a photo area on top (the photo, or a placeholder when there is none).
  showPhoto = input(false);

  photo = computed(() => photoUrl(this.recipe().recipe_id));

  rating = computed(() => averageRating(this.recipe().reviews));
  tags = computed(() => meaningfulTags(this.recipe().tags).slice(0, MAX_CARD_TAGS));
  time = computed(() => formatMinutes(this.recipe().minutes));

  readonly tagLabel = tagLabel;
}
