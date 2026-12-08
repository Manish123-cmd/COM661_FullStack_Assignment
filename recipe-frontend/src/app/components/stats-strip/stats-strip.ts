import {
  Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, viewChildren,
} from '@angular/core';

import { REDUCED_MOTION_OK, gsap } from '../../animation/gsap';
import { Recipe } from '../../models/recipe';

interface Stat {
  label: string;
  value: number;
  decimals: number;
}

const format = (value: number, decimals: number) =>
  value.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Three figures for the collection (recipes, reviews, average rating) that
 * count up the first time the strip scrolls into view. The counting digits
 * are hidden from screen readers; each figure is also given as plain text.
 */
@Component({
  selector: 'app-stats-strip',
  templateUrl: './stats-strip.html',
  styleUrl: './stats-strip.css',
})
export class StatsStrip {
  recipes = input<Recipe[]>([]);

  protected stats = computed<Stat[] | null>(() => {
    const recipes = this.recipes();
    if (!recipes.length) {
      return null;
    }
    const ratings = recipes.flatMap(r =>
      r.reviews.map(v => v.rating).filter(n => typeof n === 'number' && n >= 1 && n <= 5),
    );
    const average = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    return [
      { label: 'recipes', value: recipes.length, decimals: 0 },
      { label: 'reviews', value: recipes.reduce((n, r) => n + r.reviews.length, 0), decimals: 0 },
      { label: 'average rating', value: Math.round(average * 10) / 10, decimals: 1 },
    ];
  });

  protected readonly labels = ['recipes', 'reviews', 'average rating'];
  protected format = format;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private nums = viewChildren<ElementRef<HTMLElement>>('num');

  constructor() {
    let mm: ReturnType<typeof gsap.matchMedia> | undefined;
    inject(DestroyRef).onDestroy(() => mm?.revert());

    // Runs once, on the first render that has the figures.
    afterRenderEffect(() => {
      const stats = this.stats();
      const els = this.nums().map(n => n.nativeElement);
      if (!stats || mm) {
        return;
      }
      const show = () => els.forEach((el, i) => (el.textContent = format(stats[i].value, stats[i].decimals)));
      show();
      mm = gsap.matchMedia();
      mm.add(REDUCED_MOTION_OK, () => {
        els.forEach((el, i) => {
          const { value, decimals } = stats[i];
          const counter = { v: 0 };
          el.textContent = format(0, decimals);
          gsap.to(counter, {
            v: value,
            duration: 1.6,
            delay: i * 0.12,
            ease: 'power2.out',
            scrollTrigger: { trigger: this.host.nativeElement, start: 'top 90%', once: true },
            onUpdate: () => (el.textContent = format(counter.v, decimals)),
          });
        });
        return show;
      });
    });
  }
}
