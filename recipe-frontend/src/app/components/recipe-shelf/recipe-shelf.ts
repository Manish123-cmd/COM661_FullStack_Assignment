import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { Icon } from '../icon/icon';
import { Reveal } from '../../directives/reveal';
import { Recipe, averageRating } from '../../models/recipe';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';
import { formatMinutes } from '../../utils/text';

const SHELF_SIZE = 16;

interface ShelfItem {
  id: number;
  name: string;
  time: string;
  rating: number | null;
  reviews: number;
  tag: string | null;
}

/**
 * Home page "Explore" band: a horizontal shelf of recipes, quickest first,
 * that scrolls sideways (wheel, touch, keyboard or the two arrow buttons),
 * ending with a link to the full list. Replaces the old 3D recipe globe.
 */
@Component({
  selector: 'app-recipe-shelf',
  imports: [RouterLink, DecimalPipe, Icon, Reveal],
  templateUrl: './recipe-shelf.html',
  styleUrl: './recipe-shelf.css',
})
export class RecipeShelf {
  recipes = input<Recipe[]>([]);
  loading = input(false);
  error = input<string | null>(null);
  retry = output<void>();

  readonly skeletons = Array.from({ length: 5 }, (_, i) => i);

  items = computed<ShelfItem[]>(() =>
    [...this.recipes()]
      .sort((a, b) => a.minutes - b.minutes || a.name.localeCompare(b.name))
      .slice(0, SHELF_SIZE)
      .map(r => {
        const rated = r.reviews.filter(v => typeof v.rating === 'number' && v.rating >= 1 && v.rating <= 5);
        const tag = meaningfulTags(r.tags)[0];
        return {
          id: r.recipe_id,
          name: r.name,
          time: formatMinutes(r.minutes),
          rating: averageRating(r.reviews),
          reviews: rated.length,
          tag: tag ? tagLabel(tag) : null,
        };
      }),
  );

  /** Whether the shelf can scroll further left / right (updated on scroll). */
  atStart = signal(true);
  atEnd = signal(false);

  private track = viewChild<ElementRef<HTMLElement>>('track');

  onScroll(): void {
    const el = this.track()?.nativeElement;
    if (!el) {
      return;
    }
    this.atStart.set(el.scrollLeft <= 4);
    this.atEnd.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }

  /** Scroll by most of the visible width. */
  page(direction: -1 | 1): void {
    const el = this.track()?.nativeElement;
    if (!el) {
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: reduced ? 'auto' : 'smooth' });
  }
}
