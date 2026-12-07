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

import { Icon } from '../icon/icon';

import { AuthService } from '../../services/auth.service';
import { FEATURED_RECIPES } from '../../config/featured-recipes';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes } from '../../utils/text';
import { CardPlacement, scatterCards } from './scatter-layout';

// Card size limits per screen type (3:2 photos). Cards shrink below the
// minimum only if the free area is too small to fit them all.
const SIZE = {
  desktop: { min: 200, max: 300 },
  tablet: { min: 150, max: 190 },
  phone: { min: 110, max: 150 },
};
// Free space for the cards: 32px below the buttons, 24px from the sides and bottom.
const GAP_BELOW_BUTTONS = 32;
const SIDE_MARGIN = 24;
const BOTTOM_MARGIN = 24;
const RELAYOUT_DEBOUNCE_MS = 120;

const PHONE_MAX_CARDS = 6;

interface HeroCard {
  recipeId: number;
  name: string;
  image: string;
  alt: string;
  minutes: string | null;
  rating: number | null;
  place: CardPlacement;
}

/**
 * Home page hero: headline + search on top, and recipe photos laid out on the
 * counter in the free space below (one screen tall, no scroll effects).
 * Positions come from a seeded random layout measured at runtime, so every
 * photo is fully visible and never overlaps the text.
 */
@Component({
  selector: 'app-falling-hero',
  imports: [RouterLink, FormsModule, DecimalPipe, Icon],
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
  tablet = signal(false);

  /** Measured layout: card width and one placement per card (empty until measured). */
  cardWidth = signal(240);
  private placements = signal<CardPlacement[]>([]);

  private featured = computed(() =>
    FEATURED_RECIPES.slice(0, this.phone() ? PHONE_MAX_CARDS : FEATURED_RECIPES.length),
  );

  cards = computed<HeroCard[]>(() => {
    const placements = this.placements();
    const byId = new Map(this.recipes().map(r => [r.recipe_id, r]));
    return this.featured().map((f, i) => {
      const recipe = byId.get(f.recipeId);
      return {
        ...f,
        minutes: recipe ? formatMinutes(recipe.minutes) : null,
        rating: recipe ? averageRating(recipe.reviews) : null,
        place: placements[i] ?? { x: -9999, y: -9999, rot: 0 },
      };
    });
  });

  private sticky = viewChild.required<ElementRef<HTMLElement>>('sticky');
  private copy = viewChild.required<ElementRef<HTMLElement>>('copy');
  private actions = viewChild.required<ElementRef<HTMLElement>>('actions');
  private relayoutTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      const phone = window.matchMedia('(max-width: 575.98px)');
      const tablet = window.matchMedia('(min-width: 576px) and (max-width: 991.98px)');
      this.phone.set(phone.matches);
      this.tablet.set(tablet.matches);
      const onPhone = (e: MediaQueryListEvent) => {
        this.phone.set(e.matches);
        this.relayout();
      };
      const onTablet = (e: MediaQueryListEvent) => this.tablet.set(e.matches);
      phone.addEventListener('change', onPhone);
      tablet.addEventListener('change', onTablet);

      // Measure the free area and place the cards now, then again (debounced)
      // whenever the hero or its text block changes size.
      this.relayout();
      const resize = new ResizeObserver(() => {
        clearTimeout(this.relayoutTimer);
        this.relayoutTimer = setTimeout(() => this.relayout(), RELAYOUT_DEBOUNCE_MS);
      });
      resize.observe(this.sticky().nativeElement);
      resize.observe(this.copy().nativeElement);

      this.destroyRef.onDestroy(() => {
        phone.removeEventListener('change', onPhone);
        tablet.removeEventListener('change', onTablet);
        resize.disconnect();
        clearTimeout(this.relayoutTimer);
      });
    });
  }

  /**
   * Card area = from 32px below the buttons to 24px above the bottom of the
   * screen, with 24px side margins (coordinates relative to the sticky
   * viewport, where the cards are positioned).
   */
  private relayout(): void {
    const sticky = this.sticky().nativeElement;
    const box = sticky.getBoundingClientRect();
    const buttonsBottom = this.actions().nativeElement.getBoundingClientRect().bottom - box.top;
    const area = {
      left: SIDE_MARGIN,
      right: sticky.clientWidth - SIDE_MARGIN,
      top: buttonsBottom + GAP_BELOW_BUTTONS,
      bottom: sticky.clientHeight - BOTTOM_MARGIN,
    };
    const size = this.phone() ? SIZE.phone : this.tablet() ? SIZE.tablet : SIZE.desktop;
    const result = scatterCards(area, this.featured().length, size.min, size.max);
    this.cardWidth.set(result.cardWidth);
    this.placements.set(result.placements);
  }

  search(): void {
    const ingredient = this.ingredient.trim();
    this.router.navigate(['/recipes'], { queryParams: ingredient ? { ingredient } : {} });
  }
}
