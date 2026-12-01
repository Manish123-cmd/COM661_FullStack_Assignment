import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';

import { AuthService } from '../../services/auth.service';
import { FEATURED_RECIPES } from '../../config/featured-recipes';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes } from '../../utils/text';

/** A card position on the tilted plane: centre (x, y) in % of the plane, tilt in degrees. */
interface Slot {
  x: number;
  y: number;
  rot: number;
}

// Layouts for each card count, listed back (top of the plane) to front.
// Two cards are cut off at the top-left / top-right corners, then rows overlap
// towards the front centre. Counts without their own table use the first
// N slots of the 8-card layout.
const LAYOUTS: Record<number, Slot[]> = {
  8: [
    { x: 9, y: 10, rot: -4 }, { x: 91, y: 8, rot: 3 },
    { x: 38, y: 22, rot: 2 }, { x: 62, y: 20, rot: -3 },
    { x: 25, y: 38, rot: -2 }, { x: 75, y: 36, rot: 4 },
    { x: 42, y: 52, rot: -1 }, { x: 59, y: 55, rot: 2 },
  ],
  7: [
    { x: 9, y: 10, rot: -4 }, { x: 91, y: 8, rot: 3 },
    { x: 38, y: 22, rot: 2 }, { x: 62, y: 20, rot: -3 },
    { x: 27, y: 39, rot: -2 }, { x: 73, y: 37, rot: 4 },
    { x: 50, y: 50, rot: -1 },
  ],
  6: [
    { x: 8, y: 12, rot: -4 }, { x: 92, y: 10, rot: 3 },
    { x: 33, y: 30, rot: 2 }, { x: 67, y: 28, rot: -3 },
    { x: 40, y: 50, rot: -2 }, { x: 62, y: 54, rot: 3 },
  ],
};
// Where each card starts its fall: a different-looking spin per card (±20°).
const FALL_SPIN = [-17, 14, -9, 19, -13, 8, -20, 11];

const PHONE_MAX_CARDS = 6;
const VH_PER_CARD = 14;
const VH_PER_CARD_PHONE = 10;
const MAX_PARALLAX_DEG = 4;

interface HeroCard {
  recipeId: number;
  name: string;
  image: string;
  alt: string;
  minutes: string | null;
  rating: number | null;
  slot: Slot;
  spin: number;
}

/**
 * Home page hero: headline + search on top, and a tilted 3D "table" below
 * where recipe photos fall into place one by one as you scroll
 * (one scroll step ≈ one card; scrolling back up lifts them off again).
 */
@Component({
  selector: 'app-falling-hero',
  imports: [RouterLink, FormsModule, DecimalPipe],
  templateUrl: './falling-hero.html',
  styleUrl: './falling-hero.css',
})
export class FallingHero {
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  protected auth = inject(AuthService);

  /** All recipes, used to show cooking time and rating on the cards. */
  recipes = input<Recipe[]>([]);

  ingredient = '';

  phone = signal(false);
  reducedMotion = signal(false);
  /** How many cards have landed (cards 0..landed-1). */
  landed = signal(0);

  cards = computed<HeroCard[]>(() => {
    const featured = FEATURED_RECIPES.slice(0, this.phone() ? PHONE_MAX_CARDS : FEATURED_RECIPES.length);
    const layout = LAYOUTS[featured.length] ?? LAYOUTS[8];
    const byId = new Map(this.recipes().map(r => [r.recipe_id, r]));
    return featured.map((f, i) => {
      const recipe = byId.get(f.recipeId);
      return {
        ...f,
        minutes: recipe ? formatMinutes(recipe.minutes) : null,
        rating: recipe ? averageRating(recipe.reviews) : null,
        slot: layout[i] ?? layout[layout.length - 1],
        spin: FALL_SPIN[i % FALL_SPIN.length],
      };
    });
  });

  /** Total height: one screen plus a scroll step per card (none with reduced motion). */
  sectionHeight = computed(() =>
    this.reducedMotion()
      ? null
      : `calc(100svh + ${this.cards().length * (this.phone() ? VH_PER_CARD_PHONE : VH_PER_CARD)}vh)`,
  );

  private section = viewChild.required<ElementRef<HTMLElement>>('section');
  private tilt = viewChild.required<ElementRef<HTMLElement>>('tilt');
  private raf = 0;

  constructor() {
    afterNextRender(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const phone = window.matchMedia('(max-width: 575.98px)');
      const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
      this.reducedMotion.set(reduce.matches);
      this.phone.set(phone.matches);
      const onPhone = (e: MediaQueryListEvent) => {
        this.phone.set(e.matches);
        this.schedule();
      };
      phone.addEventListener('change', onPhone);

      // Read the scroll position at most once per frame.
      const onScroll = () => this.schedule();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      this.update();

      // Gentle parallax tilt following the mouse (not on touch screens).
      const onMove = (e: PointerEvent) => {
        if (this.reducedMotion() || !finePointer.matches || e.pointerType !== 'mouse') {
          return;
        }
        const nx = e.clientX / window.innerWidth - 0.5;
        const ny = e.clientY / window.innerHeight - 0.5;
        const el = this.tilt().nativeElement;
        el.style.setProperty('--tilt-x', `${(-ny * 2 * MAX_PARALLAX_DEG).toFixed(2)}deg`);
        el.style.setProperty('--tilt-y', `${(nx * 2 * MAX_PARALLAX_DEG).toFixed(2)}deg`);
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      this.destroyRef.onDestroy(() => {
        phone.removeEventListener('change', onPhone);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('pointermove', onMove);
        cancelAnimationFrame(this.raf);
      });
    });
  }

  private schedule(): void {
    if (!this.raf) {
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.update();
      });
    }
  }

  /** Card i lands once the scroll progress passes (i + 0.5) / count. */
  private update(): void {
    const count = this.cards().length;
    if (this.reducedMotion()) {
      this.landed.set(count);
      return;
    }
    const rect = this.section().nativeElement.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, -rect.top / scrollable)) : 1;
    let landed = 0;
    while (landed < count && progress > (landed + 0.5) / count) {
      landed++;
    }
    if (landed !== this.landed()) {
      this.landed.set(landed);  // only changes (not every frame) trigger a render
    }
  }

  search(): void {
    const ingredient = this.ingredient.trim();
    this.router.navigate(['/recipes'], { queryParams: ingredient ? { ingredient } : {} });
  }
}
