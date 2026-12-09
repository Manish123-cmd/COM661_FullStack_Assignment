import {
  Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { REDUCED_MOTION_OK, SplitText, fontsReady, gsap } from '../../animation/gsap';
import { tagLabel } from '../../config/hidden-tags';
import { Magnetic } from '../../directives/magnetic';
import { Icon } from '../icon/icon';
import { SelectMenu, SelectOption } from '../select-menu/select-menu';

/** Categories offered in the search bar: recipe tag -> name shown. */
const CATEGORIES: Record<string, string> = {
  'main-dish': 'Main dishes',
  desserts: 'Desserts',
  salads: 'Salads',
  'soups-stews': 'Soups & stews',
  breads: 'Breads',
  beverages: 'Drinks',
  vegetarian: 'Vegetarian',
  easy: 'Easy',
  healthy: 'Healthy',
  'low-carb': 'Low carb',
};

/** A category's name: ours for the list above, otherwise the tag in sentence case. */
export function categoryLabel(tag: string): string {
  const label = CATEGORIES[tag] ?? tagLabel(tag);
  return label.charAt(0).toUpperCase() + label.slice(1);
}
const TIMES = [15, 30, 60];

export interface RecipeSearch {
  ingredient: string;
  tag: string;
  maxMinutes: number | null;
}

/**
 * Top of /recipes: a darkened food photo with the question, a short line
 * and one search pill (ingredient, category, time). It only edits a copy of
 * the applied filters; Search sends them up, the page puts them in the URL.
 */
@Component({
  selector: 'app-recipes-hero',
  imports: [FormsModule, Icon, Magnetic, SelectMenu],
  templateUrl: './recipes-hero.html',
  styleUrl: './recipes-hero.css',
})
export class RecipesHero {
  /** The filters in the URL. */
  ingredient = input('');
  tag = input('');
  maxMinutes = input<number | null>(null);
  /** Number of recipes, for the line under the question (if known). */
  count = input<number | null>(null);
  search = output<RecipeSearch>();
  clear = output<void>();

  // Editable copies, reset whenever the applied filters change
  protected ing = linkedSignal(() => this.ingredient());
  protected cat = linkedSignal(() => this.tag());
  protected max = linkedSignal(() => this.maxMinutes());

  protected active = computed(() => !!(this.ingredient() || this.tag() || this.maxMinutes() !== null));
  /** The fixed list, plus the applied tag if it came from elsewhere (a tag chip). */
  protected categories = computed<SelectOption<string>[]>(() => {
    const tags = Object.keys(CATEGORIES);
    const current = this.tag();
    if (current && !tags.includes(current)) {
      tags.push(current);
    }
    return [{ value: '', label: 'All categories' }, ...tags.map(value => ({ value, label: categoryLabel(value) }))];
  });
  protected times = computed<SelectOption<number | null>[]>(() => {
    const list = [...TIMES];
    const current = this.maxMinutes();
    if (current !== null && !list.includes(current)) {
      list.push(current);
      list.sort((a, b) => a - b);
    }
    return [{ value: null, label: 'Any time' }, ...list.map(value => ({ value, label: `${value} min or less` }))];
  });

  private title = viewChild.required<ElementRef<HTMLElement>>('title');
  private sub = viewChild.required<ElementRef<HTMLElement>>('sub');
  private bar = viewChild.required<ElementRef<HTMLElement>>('bar');
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const mm = gsap.matchMedia();
      let destroyed = false;
      destroyRef.onDestroy(() => {
        destroyed = true;
        mm.revert();
      });
      fontsReady().then(() => {
        if (destroyed) {
          return;
        }
        const root = this.host.nativeElement;
        // Entrance: the question's lines rise, then the line and the search bar fade up.
        mm.add(REDUCED_MOTION_OK, () => {
          const split = SplitText.create(this.title().nativeElement, {
            type: 'lines',
            mask: 'lines',
            aria: 'auto',
            autoSplit: true,
            onSplit: self => gsap.from(self.lines, { yPercent: 110, duration: 1, stagger: 0.1, ease: 'expo.out' }),
          });
          root.classList.add('is-in');
          gsap.from([this.sub().nativeElement, this.bar().nativeElement], {
            opacity: 0, y: 20, duration: 0.8, stagger: 0.12, delay: 0.35, ease: 'power3.out',
          });
          return () => split.revert();
        });
        mm.add('(prefers-reduced-motion: reduce)', () => root.classList.add('is-in'));
      });
    });
  }

  protected submit(): void {
    this.search.emit({ ingredient: this.ing().trim(), tag: this.cat(), maxMinutes: this.max() });
  }
}
