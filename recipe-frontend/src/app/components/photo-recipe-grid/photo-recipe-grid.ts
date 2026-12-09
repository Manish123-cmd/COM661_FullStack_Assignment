import {
  Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { REDUCED_MOTION_OK, ScrollTrigger, gsap } from '../../animation/gsap';
import { Icon } from '../icon/icon';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes, titleCase } from '../../utils/text';
import { photoUrl } from '../../utils/recipe-photo';

/**
 * Large photo cards (photo, name, rating · reviews, time) for the recipes
 * that have a photo. They rise in, in small staggered groups, as they scroll
 * into view (not with reduced motion).
 */
@Component({
  selector: 'app-photo-recipe-grid',
  imports: [RouterLink, DecimalPipe, Icon],
  templateUrl: './photo-recipe-grid.html',
  styleUrl: './photo-recipe-grid.css',
})
export class PhotoRecipeGrid {
  recipes = input.required<Recipe[]>();
  headingLevel = input<2 | 3>(3);

  protected cards = computed(() =>
    this.recipes().map(r => ({
      id: r.recipe_id,
      name: titleCase(r.name),
      photo: photoUrl(r.recipe_id),
      rating: averageRating(r.reviews),
      reviews: r.reviews.length,
      time: formatMinutes(r.minutes),
    })),
  );

  private items = viewChildren<ElementRef<HTMLElement>>('item');

  constructor() {
    let mm: ReturnType<typeof gsap.matchMedia> | undefined;
    inject(DestroyRef).onDestroy(() => mm?.revert());

    // Re-run when the cards change (a different list).
    afterRenderEffect(() => {
      const els = this.items().map(i => i.nativeElement);
      mm?.revert();
      if (!els.length) {
        return;
      }
      mm = gsap.matchMedia();
      mm.add(REDUCED_MOTION_OK, () => {
        gsap.set(els, { opacity: 0, y: 32 });
        ScrollTrigger.batch(els, {
          start: 'top 92%',
          once: true,
          onEnter: batch => gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' }),
        });
        return () => gsap.set(els, { clearProps: 'opacity,transform' });
      });
    });
  }
}
