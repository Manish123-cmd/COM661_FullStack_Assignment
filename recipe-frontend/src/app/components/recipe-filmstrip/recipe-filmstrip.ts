import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { Icon } from '../icon/icon';

import { Recipe, averageRating } from '../../models/recipe';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';
import { formatMinutes, titleCase } from '../../utils/text';
import { photoUrl } from '../../utils/recipe-photo';

// Where a card sits for each whole distance from the centre (0 = active card).
// Fractional distances (while dragging) are interpolated between the columns.
//                     0     1     2     3     4     5
const OFFSET_X = /*×w*/ [0, 0.64, 1.02, 1.30, 1.52, 1.68];
const SCALE = [1, 0.76, 0.62, 0.52, 0.45, 0.4];
const ROTATE_Y = [0, 10, 14, 16, 18, 18]; // degrees, turned away from the centre
const OPACITY = [1, 1, 1, 1, 0.7, 0];     // hidden from distance 5
const VEIL = [0, 0.22, 0.4, 0.55, 0.68, 0.75];
const MAX_DISTANCE = 5;

const DRAG_THRESHOLD_PX = 6;   // movement before a press becomes a drag
const WHEEL_THROTTLE_MS = 260;

interface FilmCard {
  recipe: Recipe;
  number: string;
  title: string;
  time: string;
  rating: number | null;
  ingredients: string;
  tag: string | null;
  counts: string;
  /** Photo URL, or null: then the panel stays plain green. */
  photo: string | null;
  url: string;
  ariaLabel: string;
}

interface CardStyle {
  transform: string;
  opacity: number;
  zIndex: number;
  veil: number;
  hidden: boolean;
}

/**
 * 3D "filmstrip" carousel of recipe cards (CSS 3D transforms, no library).
 * The active card is large in the centre; the others fan out to both sides.
 * Arrows, buttons, ← → Home End, drag/swipe and horizontal wheel move it.
 * Clicking a side card centres it; clicking the centre card opens the recipe.
 */
@Component({
  selector: 'app-recipe-filmstrip',
  imports: [DecimalPipe, Icon],
  templateUrl: './recipe-filmstrip.html',
  styleUrl: './recipe-filmstrip.css',
})
export class RecipeFilmstrip {
  private router = inject(Router);
  private injector = inject(Injector);

  recipes = input.required<Recipe[]>();
  /** Accessible name of the carousel. */
  label = input('Recipes');
  /** Number printed on the first card (e.g. 13 on page 2 with 12 per page). */
  firstNumber = input(1);
  /** Total results for the counter ("05 / 17"); defaults to the last card's number. */
  total = input<number | null>(null);

  // Index of the centre card. A new recipes array (new search) resets it to 0.
  active = linkedSignal({ source: this.recipes, computation: () => 0 });
  // Fractional offset (in cards) while dragging; 0 otherwise.
  private dragOffset = signal(0);
  dragging = signal(false);

  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private cardEls = viewChildren<ElementRef<HTMLAnchorElement>>('card');

  count = computed(() => this.recipes().length);
  private position = computed(() => this.active() + this.dragOffset());

  cards = computed<FilmCard[]>(() =>
    this.recipes().map((recipe, i) => {
      const rating = averageRating(recipe.reviews);
      const title = titleCase(recipe.name);
      const time = formatMinutes(recipe.minutes);
      const tag = meaningfulTags(recipe.tags)[0];
      return {
        recipe,
        number: pad2(this.firstNumber() + i),
        title,
        time,
        rating,
        ingredients: recipe.ingredients.slice(0, 4).join(' · '),
        tag: tag ? tagLabel(tag) : null,
        counts: `${recipe.ingredients.length} ingredients · ${recipe.steps.length} steps`,
        photo: photoUrl(recipe.recipe_id),
        url: this.router.serializeUrl(this.router.createUrlTree(['/recipes', recipe.recipe_id])),
        ariaLabel:
          `${title}, ${time}` +
          (rating !== null ? `, rated ${rating.toFixed(1)} out of 5` : '') +
          '. Open recipe.',
      };
    }),
  );

  styles = computed<CardStyle[]>(() => {
    const position = this.position();
    return this.recipes().map((_, i) => cardStyle(i - position));
  });

  counterNow = computed(() => pad2(this.firstNumber() + this.active()));
  counterTotal = computed(() => pad2(this.total() ?? this.firstNumber() + this.count() - 1));
  activeTitle = computed(() => this.cards()[this.active()]?.title ?? '');

  // ------------------------------------------------------------ navigation

  goTo(index: number, focusCard = false): void {
    const next = Math.max(0, Math.min(this.count() - 1, index));
    // Pressing on a card focuses it; if a drag/wheel/key then moves the strip,
    // that card becomes aria-hidden, so focus must follow to the new centre card.
    const focused = document.activeElement;
    const cardHasFocus = !!focused?.classList.contains('fs-card') && this.stage().nativeElement.contains(focused);
    this.active.set(next);
    if (focusCard || cardHasFocus) {
      // The old centre card becomes aria-hidden; move focus to the new one.
      afterNextRender(() => this.cardEls()[next]?.nativeElement.focus(), { injector: this.injector });
    }
  }

  prev(): void {
    this.goTo(this.active() - 1);
  }

  next(): void {
    this.goTo(this.active() + 1);
  }

  onKeydown(event: KeyboardEvent): void {
    const targets: Record<string, number> = {
      ArrowLeft: this.active() - 1,
      ArrowRight: this.active() + 1,
      Home: 0,
      End: this.count() - 1,
    };
    if (!(event.key in targets)) {
      return;
    }
    event.preventDefault();
    const fromCard = !!(event.target as HTMLElement).closest('.fs-card');
    this.goTo(targets[event.key], fromCard);
  }

  // ----------------------------------------------------------------- clicks

  onCardClick(event: MouseEvent, index: number): void {
    if (this.suppressClick) {
      event.preventDefault();
      return;
    }
    if (index !== this.active()) {
      // Side card: bring it to the centre instead of opening it.
      event.preventDefault();
      this.goTo(index);
      return;
    }
    // Centre card: let Ctrl/Cmd/Shift-click open a new tab/window as usual.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    this.router.navigateByUrl(this.cards()[index].url);
  }

  // ------------------------------------------------------------- drag/swipe

  private pointer: { id: number; startX: number; startPos: number; unit: number; captured: boolean } | null = null;
  private suppressClick = false;

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.count() < 2) {
      return;
    }
    const card = this.stage().nativeElement.querySelector<HTMLElement>('.fs-card');
    // One card of movement = the distance between the centre and the first side card.
    const unit = Math.max(40, (card?.offsetWidth ?? 260) * OFFSET_X[1]);
    this.pointer = { id: event.pointerId, startX: event.clientX, startPos: this.active(), unit, captured: false };
  }

  onPointerMove(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || event.pointerId !== p.id) {
      return;
    }
    const dx = event.clientX - p.startX;
    if (!p.captured) {
      if (Math.abs(dx) <= DRAG_THRESHOLD_PX) {
        return; // still a click: don't capture, or the click never reaches the card
      }
      p.captured = true;
      this.stage().nativeElement.setPointerCapture(event.pointerId);
      this.dragging.set(true);
    }
    // Allow a little over-drag past the ends, then stop.
    const min = -0.35 - p.startPos;
    const max = this.count() - 1 + 0.35 - p.startPos;
    this.dragOffset.set(Math.max(min, Math.min(max, -dx / p.unit)));
  }

  onPointerUp(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || event.pointerId !== p.id) {
      return;
    }
    this.pointer = null;
    if (!p.captured) {
      return; // a plain click: the card's click handler deals with it
    }
    // Snap to the nearest card.
    const target = Math.round(this.position());
    this.dragOffset.set(0);
    this.dragging.set(false);
    this.goTo(target);
    // Ignore the click the browser may fire right after a drag.
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false));
  }

  // ------------------------------------------------------------------ wheel

  private lastWheel = 0;

  onWheel(event: WheelEvent): void {
    // Horizontal trackpad swipe, or Shift + mouse wheel. Plain vertical scrolling
    // is left alone so the page still scrolls.
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontal ? event.deltaX : event.shiftKey ? event.deltaY : 0;
    if (Math.abs(delta) < 4) {
      return;
    }
    event.preventDefault();
    const now = performance.now();
    if (now - this.lastWheel < WHEEL_THROTTLE_MS) {
      return;
    }
    this.lastWheel = now;
    this.goTo(this.active() + (delta > 0 ? 1 : -1));
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function interpolate(table: number[], distance: number): number {
  if (distance >= MAX_DISTANCE) {
    return table[MAX_DISTANCE];
  }
  const i = Math.floor(distance);
  return table[i] + (table[i + 1] - table[i]) * (distance - i);
}

/** Transform etc. for a card `offset` cards away from the centre (negative = left). */
function cardStyle(offset: number): CardStyle {
  const distance = Math.abs(offset);
  const side = Math.sign(offset);
  const x = side * interpolate(OFFSET_X, distance);
  const scale = interpolate(SCALE, distance);
  const rotate = side * interpolate(ROTATE_Y, distance);
  return {
    transform: `translate3d(calc(var(--fs-card-w) * ${x.toFixed(4)}), 0, 0) scale(${scale.toFixed(4)}) rotateY(${rotate.toFixed(2)}deg)`,
    opacity: interpolate(OPACITY, distance),
    zIndex: 100 - Math.round(distance * 10),
    veil: interpolate(VEIL, distance),
    hidden: distance >= MAX_DISTANCE,
  };
}
