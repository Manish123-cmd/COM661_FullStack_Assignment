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
import { HeroShapes } from '../hero-shapes/hero-shapes';
import { Magnetic } from '../../directives/magnetic';
import { REDUCED_MOTION_OK, SplitText, fontsReady, gsap } from '../../animation/gsap';
import { addSquiggle, charSpan, removeSquiggle } from '../../animation/squiggle';

import { AuthService } from '../../services/auth.service';
import { FEATURED_RECIPES } from '../../config/featured-recipes';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes } from '../../utils/text';
import { CardPlacement, scatterCards } from './scatter-layout';

// Card size limits per screen type (3:2 photos). Cards shrink below the
// minimum only if the free area is too small to fit them all.
// With motion the headline makes way and the photos get the whole screen,
// so they can be much larger. (Reduced motion keeps the headline: SIZE.)
const FULL_SIZE = {
  desktop: { min: 280, max: 460 },
  tablet: { min: 200, max: 320 },
  phone: { min: 160, max: 250 },
};
const FULL_FILL = 0.62;        // share of the screen the photos cover
const COPY_FADE_SHARE = 0.85;  // the headline is gone by 85% of the way to the first landing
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
// Where each card starts its fall: a different-looking spin per card (±20°).
const FALL_SPIN = [-17, 14, -9, 19, -13, 8, -20, 11];

const PHONE_MAX_CARDS = 6;
const VH_PER_CARD = 14;
const VH_PER_CARD_PHONE = 10;
// Kept small so the tilt never pushes a card out of its area (margins are 24px+).
const MAX_PARALLAX_DEG = 2;

interface HeroCard {
  recipeId: number;
  name: string;
  image: string;
  alt: string;
  minutes: string | null;
  rating: number | null;
  place: CardPlacement;
  spin: number;
}

/**
 * Home page hero: headline + search on top, and recipe photos "tossed on a
 * table" in the free space below, each falling into place as you scroll
 * (one scroll step ≈ one card; scrolling back up lifts them off again).
 * Positions come from a seeded random layout measured at runtime, so every
 * photo is fully visible and never overlaps the text.
 */
@Component({
  selector: 'app-falling-hero',
  imports: [RouterLink, FormsModule, DecimalPipe, Icon, HeroShapes, Magnetic],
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
  reducedMotion = signal(false);
  /** How many cards have landed (cards 0..landed-1). */
  landed = signal(0);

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
  private sticky = viewChild.required<ElementRef<HTMLElement>>('sticky');
  private copy = viewChild.required<ElementRef<HTMLElement>>('copy');
  private actions = viewChild.required<ElementRef<HTMLElement>>('actions');
  private tilt = viewChild.required<ElementRef<HTMLElement>>('tilt');
  private title = viewChild.required<ElementRef<HTMLElement>>('title');
  private sub = viewChild.required<ElementRef<HTMLElement>>('sub');
  private searchForm = viewChild.required<ElementRef<HTMLElement>>('searchForm');
  private ingredientInput = viewChild.required<ElementRef<HTMLInputElement>>('ingredientInput');
  private raf = 0;
  private relayoutTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.entrance());

    afterNextRender(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
      this.reducedMotion.set(reduce.matches);
      const onReduce = (e: MediaQueryListEvent) => {
        this.reducedMotion.set(e.matches);
        this.relayout();
        this.schedule();
      };
      reduce.addEventListener('change', onReduce);
      const phone = window.matchMedia('(max-width: 575.98px)');
      const tablet = window.matchMedia('(min-width: 576px) and (max-width: 991.98px)');
      this.phone.set(phone.matches);
      this.tablet.set(tablet.matches);
      const onPhone = (e: MediaQueryListEvent) => {
        this.phone.set(e.matches);
        this.relayout();
        this.schedule();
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
        tablet.removeEventListener('change', onTablet);
        resize.disconnect();
        clearTimeout(this.relayoutTimer);
        reduce.removeEventListener('change', onReduce);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('pointermove', onMove);
        cancelAnimationFrame(this.raf);
      });
    });
  }

  /**
   * Card area, in coordinates of the sticky viewport (where the cards are
   * positioned), with 24px side and bottom margins.
   * - Scrolling: the headline fades away before the first photo lands, so the
   *   photos get the whole screen below the navbar and are scattered large.
   * - Reduced motion: the headline stays, so the photos go below the buttons.
   */
  private relayout(): void {
    const sticky = this.sticky().nativeElement;
    const box = sticky.getBoundingClientRect();
    const full = !this.reducedMotion();
    const navBottom = document.querySelector('.rf-nav')?.getBoundingClientRect().bottom ?? 80;
    const top = full
      ? Math.max(0, navBottom - Math.max(0, box.top)) + 20
      : this.actions().nativeElement.getBoundingClientRect().bottom - box.top + GAP_BELOW_BUTTONS;
    const area = {
      left: SIDE_MARGIN,
      right: sticky.clientWidth - SIDE_MARGIN,
      top,
      bottom: sticky.clientHeight - BOTTOM_MARGIN,
    };
    const sizes = full ? FULL_SIZE : SIZE;
    const size = this.phone() ? sizes.phone : this.tablet() ? sizes.tablet : sizes.desktop;
    const result = scatterCards(area, this.featured().length, size.min, size.max, full ? FULL_FILL : undefined);
    this.cardWidth.set(result.cardWidth);
    this.placements.set(result.placements);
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
      const copy = this.copy().nativeElement;
      copy.style.transform = copy.style.opacity = copy.style.visibility = '';
      this.landed.set(count);
      return;
    }
    const rect = this.section().nativeElement.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, -rect.top / scrollable)) : 1;

    // The headline, search and link rise and fade out before the first photo
    // lands, making room for large photos; scrolling back brings them back.
    const out = Math.min(1, progress / ((0.5 / count) * COPY_FADE_SHARE));
    const copy = this.copy().nativeElement;
    copy.style.transform = out ? `translateY(${(-out * 80).toFixed(1)}px)` : '';
    copy.style.opacity = out ? String(1 - out) : '';
    copy.style.visibility = out >= 1 ? 'hidden' : '';
    let landed = 0;
    while (landed < count && progress > (landed + 0.5) / count) {
      landed++;
    }
    if (landed !== this.landed()) {
      this.landed.set(landed);  // only changes (not every frame) trigger a render
    }
  }

  /**
   * Kinetic headline: once the fonts are in, the letters rise out of
   * line masks, then the subline, search and link slide in. SplitText keeps
   * the heading readable to screen readers (aria-label on the h1, the split
   * pieces hidden). Reduced motion: no split, everything simply shown.
   */
  /**
   * Cycle the example in the search placeholder (chicken, salmon, basil,
   * mushrooms), scrambling from one to the next, while the field is empty
   * and not focused. A placeholder is an attribute, so the scramble runs on
   * a detached span and each frame is copied across. Returns a stop function.
   */
  private scramblePlaceholder(): () => void {
    const input = this.ingredientInput().nativeElement;
    const original = input.placeholder;
    const prefix = 'An ingredient, like ';
    const words = ['chicken', 'salmon', 'basil', 'mushrooms'];
    const proxy = document.createElement('span');
    proxy.textContent = words[0];
    let i = 0;
    const next = gsap.delayedCall(2.5, () => {
      if (!input.value && document.activeElement !== input) {
        i = (i + 1) % words.length;
        gsap.to(proxy, {
          duration: 0.9,
          scrambleText: { text: words[i], chars: 'lowercase', speed: 0.5 },
          onUpdate: () => {
            input.placeholder = prefix + proxy.textContent;
          },
        });
      }
      next.restart(true);
    });
    return () => {
      next.kill();
      gsap.killTweensOf(proxy);
      input.placeholder = original;
    };
  }

  private entrance(): void {
    const mm = gsap.matchMedia();
    const copy = this.copy().nativeElement;
    let destroyed = false;
    this.destroyRef.onDestroy(() => {
      destroyed = true;
      mm.revert();
    });

    fontsReady().then(() => {
      if (destroyed) {
        return;
      }
      mm.add(REDUCED_MOTION_OK, () => {
        const rest = [this.sub().nativeElement, this.searchForm().nativeElement, this.actions().nativeElement];
        const title = this.title().nativeElement;
        // Splitting into chars empties the key word's span: find its letters by position.
        const keyEl = title.querySelector('.rf-key');
        const key = keyEl ? charSpan(title, keyEl) : null;
        const split = SplitText.create(title, {
          type: 'lines,chars',
          mask: 'lines',
          aria: 'auto',
          autoSplit: true,
          // Re-split on resize; returning the tween carries its progress over.
          onSplit: self => {
            const tl = gsap.timeline();
            const path = key ? addSquiggle(title, self.chars.slice(key.start, key.start + key.length)) : null;
            tl.from(self.chars, {
              yPercent: 110,
              rotation: 8,
              transformOrigin: '0% 100%',
              stagger: 0.03,
              duration: 1.1,
              ease: 'expo.out',
            });
            if (path) {
              tl.from(path, { drawSVG: '0%', duration: 0.8, ease: 'power2.inOut' }, 0.9);
            }
            return tl;
          },
        });
        copy.classList.add('is-in');
        gsap.from(rest, { opacity: 0, y: 24, duration: 0.8, ease: 'power3.out', stagger: 0.1, delay: 0.55 });
        const stopScramble = this.scramblePlaceholder();
        return () => {
          stopScramble();
          split.revert();
          removeSquiggle(title);
          copy.classList.remove('is-in');
        };
      });
      // Reduced motion: nothing hidden, nothing split.
      mm.add('(prefers-reduced-motion: reduce)', () => {
        copy.classList.add('is-in');
      });
    });
  }

  search(): void {
    const ingredient = this.ingredient.trim();
    this.router.navigate(['/recipes'], { queryParams: ingredient ? { ingredient } : {} });
  }
}
