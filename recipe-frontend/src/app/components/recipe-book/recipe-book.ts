import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { Recipe } from '../../models/recipe';
import { titleCase } from '../../utils/text';
import { BookLeftPage } from './book-left-page';
import { BookRightPage } from './book-right-page';
import { Icon } from '../icon/icon';
import { photoUrl } from '../../utils/recipe-photo';

const FLIP_MS = 800;
const WHEEL_THROTTLE_MS = 700;
const DRAG_THRESHOLD_PX = 6;
const EDGE_ZONE = 0.3;            // outer 30% of a page starts a drag-to-turn
const FADE_MS = 160;              // reduced motion: crossfade instead of flipping

type Dir = 'next' | 'prev';
type Side = 'left' | 'right';

/** One printed page: which recipe, which side, and its number in the whole book. */
interface PageRef {
  recipe: Recipe;
  number: number;     // recipe position in the full results (1-based)
  side: Side;
}

/** Where the reader is: recipe index in the current results page (+ side on phones). */
interface Position {
  index: number;
  side: Side;
}

/** A page being turned, and what is visible underneath while it turns. */
interface Flip {
  dir: Dir;
  front: PageRef;
  back: PageRef | null;          // null on phones (one page at a time)
  leafSide: Side;                // which half the leaf starts on (two-page view)
  baseLeft: PageRef | null;
  baseRight: PageRef | null;
  basePage: PageRef | null;      // phones
  target: Position;
}

/**
 * Recipes as an open cookbook: one recipe per spread (text left, method right),
 * pages turn with a 3D flip. Arrows, ← →, wheel (over the book, only when it is
 * fully in view and not at either end) and dragging the page edge all turn it.
 * At the end of the current results page it asks the parent for the next one.
 */
@Component({
  selector: 'app-recipe-book',
  imports: [NgTemplateOutlet, BookLeftPage, BookRightPage, Icon],
  templateUrl: './recipe-book.html',
  styleUrl: './recipe-book.css',
})
export class RecipeBook {
  /** A recipe's photo, or null (no request for a missing file). */
  protected readonly photo = photoUrl;
  private injector = inject(Injector);
  private destroyRef = inject(DestroyRef);

  recipes = input.required<Recipe[]>();
  /** Number of the first recipe of this results page in the full results (1-based). */
  firstNumber = input(1);
  total = input(0);
  page = input(1);
  totalPages = input(1);
  /** True while the parent loads another results page. */
  loading = input(false);

  /** Ask the parent for another results page (same filters). */
  pageRequest = output<number>();

  single = signal(false);       // phones / narrow screens: one page at a time
  pos = signal<Position>({ index: 0, side: 'left' });
  flip = signal<Flip | null>(null);
  private busy = false;
  private pending: { dir: Dir; from: PageRef[] } | null = null;
  private reducedMotion = false;

  private book = viewChild.required<ElementRef<HTMLElement>>('book');
  private spread = viewChild.required<ElementRef<HTMLElement>>('spread');
  private leaf = viewChild<ElementRef<HTMLElement>>('leaf');

  // ------------------------------------------------------------ what is shown

  private ref(index: number, side: Side, list = this.recipes()): PageRef | null {
    const recipe = list[index];
    return recipe ? { recipe, number: this.firstNumber() + index, side } : null;
  }

  private current = computed(() => {
    const { index, side } = this.pos();
    return {
      left: this.ref(index, 'left'),
      right: this.ref(index, 'right'),
      page: this.ref(index, this.single() ? side : 'left'),
    };
  });

  baseLeft = computed(() => (this.flip() ? this.flip()!.baseLeft : this.current().left));
  baseRight = computed(() => (this.flip() ? this.flip()!.baseRight : this.current().right));
  basePage = computed(() => (this.flip() ? this.flip()!.basePage : this.current().page));
  /** The recipe on show, for the results page's Book/Grid morph (GSAP Flip). */
  flipId = computed(() => {
    const ref = this.single() ? this.basePage() : this.baseLeft();
    return ref ? 'r' + ref.recipe.recipe_id : null;
  });

  currentRecipe = computed(() => this.recipes()[this.pos().index] ?? null);
  currentNumber = computed(() => this.firstNumber() + this.pos().index);
  counter = computed(() => `${this.currentNumber()} / ${this.total()}`);
  liveText = computed(() => {
    const r = this.currentRecipe();
    return r ? `Recipe ${this.currentNumber()} of ${this.total()}: ${titleCase(r.name)}` : '';
  });

  canNext = computed(() => {
    const { index, side } = this.pos();
    const lastHere = index >= this.recipes().length - 1 && (!this.single() || side === 'right');
    return !lastHere || this.page() < this.totalPages();
  });
  canPrev = computed(() => {
    const { index, side } = this.pos();
    const firstHere = index === 0 && (!this.single() || side === 'left');
    return !firstHere || this.page() > 1;
  });

  constructor() {
    // New results: either continue a turn that waited for them, or start at the first recipe.
    effect(() => {
      const list = this.recipes();
      untracked(() => this.onRecipes(list));
    });

    afterNextRender(() => {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const narrow = window.matchMedia('(max-width: 767.98px)');
      const setSingle = (on: boolean) => {
        const p = this.pos();
        this.single.set(on);
        this.pos.set({ index: p.index, side: on ? p.side : 'left' });
      };
      setSingle(narrow.matches);
      const onNarrow = (e: MediaQueryListEvent) => setSingle(e.matches);
      narrow.addEventListener('change', onNarrow);
      this.destroyRef.onDestroy(() => narrow.removeEventListener('change', onNarrow));
    });
  }

  private onRecipes(list: Recipe[]): void {
    const pending = this.pending;
    this.pending = null;
    if (!pending || list.length === 0) {
      this.flip.set(null);
      this.pos.set({ index: 0, side: 'left' });
      return;
    }
    // Continue the turn across results pages: from the old page to the new one.
    const target: Position = pending.dir === 'next'
      ? { index: 0, side: 'left' }
      : { index: list.length - 1, side: this.single() ? 'right' : 'left' };
    this.go(this.buildFlip(pending.dir, pending.from, this.refsAt(target, list)));
  }

  // --------------------------------------------------------------- turning

  /** The pages showing at a position: [left, right] (two-page) or [page] (single). */
  private refsAt(p: Position, list = this.recipes()): PageRef[] {
    return this.single()
      ? [this.ref(p.index, p.side, list)!]
      : [this.ref(p.index, 'left', list)!, this.ref(p.index, 'right', list)!];
  }

  private neighbour(dir: Dir): Position | null {
    const { index, side } = this.pos();
    const n = this.recipes().length;
    if (this.single()) {
      if (dir === 'next') {
        return side === 'left' ? { index, side: 'right' } : index + 1 < n ? { index: index + 1, side: 'left' } : null;
      }
      return side === 'right' ? { index, side: 'left' } : index > 0 ? { index: index - 1, side: 'right' } : null;
    }
    const i = dir === 'next' ? index + 1 : index - 1;
    return i >= 0 && i < n ? { index: i, side: 'left' } : null;
  }

  private buildFlip(dir: Dir, from: PageRef[], to: PageRef[]): Flip {
    if (this.single()) {
      // One page: the leaf turns around the left edge. Next: the current page
      // lifts off the new one. Back: the previous page comes back over it.
      const [a] = from;
      const [b] = to;
      return dir === 'next'
        ? { dir, front: a, back: null, leafSide: 'right', baseLeft: null, baseRight: null, basePage: b, target: this.posOf(b) }
        : { dir, front: b, back: null, leafSide: 'right', baseLeft: null, baseRight: null, basePage: a, target: this.posOf(b) };
    }
    const [aL, aR] = from;
    const [bL, bR] = to;
    return dir === 'next'
      // The right page (front: this recipe's method, back: next recipe's text) turns over the spine.
      ? { dir, front: aR, back: bL, leafSide: 'right', baseLeft: aL, baseRight: bR, basePage: null, target: this.posOf(bL) }
      // Mirror: the left page turns back over the spine.
      : { dir, front: aL, back: bR, leafSide: 'left', baseLeft: bL, baseRight: aR, basePage: null, target: this.posOf(bL) };
  }

  private posOf(ref: PageRef): Position {
    return { index: this.recipes().indexOf(ref.recipe), side: ref.side };
  }

  turn(dir: Dir): void {
    if (this.busy || this.pending || this.flip()) {
      return;
    }
    if (dir === 'next' ? !this.canNext() : !this.canPrev()) {
      return;
    }
    const target = this.neighbour(dir);
    const from = this.refsAt(this.pos());
    if (!target) {
      // End of this results page: load the next/previous one, then finish the turn.
      this.pending = { dir, from };
      this.pageRequest.emit(this.page() + (dir === 'next' ? 1 : -1));
      return;
    }
    this.go(this.buildFlip(dir, from, this.refsAt(target)));
  }

  /** Run a turn: the 3D flip, or a quick crossfade with reduced motion. */
  private go(flip: Flip): void {
    if (this.reducedMotion) {
      this.busy = true;
      this.crossfade(() => this.pos.set(flip.target)).then(() => (this.busy = false));
      return;
    }
    this.flip.set(flip);
    afterNextRender(() => this.animate(flip, 0, 1), { injector: this.injector });
  }

  /** Starting angle, bound in the template so the leaf never shows flat for a frame. */
  leafStart = computed(() => {
    const flip = this.flip();
    return flip ? this.frameAt(flip, 0).leaf : '';
  });

  /** Rotation of the leaf for progress p (0 = start, 1 = turned). */
  private angle(flip: Flip, p: number): number {
    if (this.single()) {
      return flip.dir === 'next' ? -180 * p : -180 * (1 - p);
    }
    return flip.dir === 'next' ? -180 * p : 180 * p;
  }

  /** Styles of the leaf and the shadows at progress p. */
  private frameAt(flip: Flip, p: number) {
    return {
      leaf: `rotateY(${this.angle(flip, p).toFixed(2)}deg)`,
      leafShade: (Math.sin(Math.PI * p) * 0.45).toFixed(3),
      // The page being uncovered starts in shadow and brightens; the one being covered darkens.
      under: (flip.dir === 'next' || !this.single() ? (1 - p) * 0.4 : p * 0.4).toFixed(3),
    };
  }

  private applyFrame(flip: Flip, p: number): void {
    const f = this.frameAt(flip, p);
    const leaf = this.leaf()?.nativeElement;
    if (leaf) {
      leaf.style.transform = f.leaf;
      leaf.querySelectorAll<HTMLElement>('.rb-leaf-shade').forEach(el => (el.style.opacity = f.leafShade));
    }
    const under = this.underShade(flip);
    if (under) {
      under.style.opacity = f.under;
    }
  }

  /** The shadow on the page that the turning leaf uncovers (or covers). */
  private underShade(flip: Flip): HTMLElement | null {
    const spread = this.spread().nativeElement;
    const which = this.single() ? '.rb-page-single' : flip.dir === 'next' ? '.rb-page-right' : '.rb-page-left';
    return spread.querySelector<HTMLElement>(`${which} > .rb-under-shade`);
  }

  /** Animate the leaf from progress p0 to p1, then finish (p1 = 1) or cancel (p1 = 0). */
  private async animate(flip: Flip, p0: number, p1: number): Promise<void> {
    this.busy = true;
    const leaf = this.leaf()?.nativeElement;
    if (this.reducedMotion || !leaf) {
      await this.crossfade(() => this.finish(flip, p1 === 1));
      this.busy = false;
      return;
    }
    const duration = Math.max(180, FLIP_MS * Math.abs(p1 - p0));
    const steps = [0, 0.25, 0.5, 0.75, 1].map(t => p0 + (p1 - p0) * t);
    const frames = steps.map(p => this.frameAt(flip, p));
    const timing: KeyframeAnimationOptions = { duration, easing: 'ease-in-out', fill: 'forwards' };
    const animations = [leaf.animate(frames.map(f => ({ transform: f.leaf })), timing)];
    leaf.querySelectorAll<HTMLElement>('.rb-leaf-shade').forEach(el =>
      animations.push(el.animate(frames.map(f => ({ opacity: f.leafShade })), timing)),
    );
    const under = this.underShade(flip);
    if (under) {
      animations.push(under.animate(frames.map(f => ({ opacity: f.under })), timing));
    }
    await Promise.all(animations.map(a => a.finished.catch(() => undefined)));
    this.finish(flip, p1 === 1);
    animations.forEach(a => a.cancel());
    if (under) {
      under.style.opacity = '';
    }
    this.busy = false;
  }

  private finish(flip: Flip, completed: boolean): void {
    if (completed) {
      this.pos.set(flip.target);
    }
    this.flip.set(null);
  }

  private async crossfade(swap: () => void): Promise<void> {
    const el = this.spread().nativeElement;
    await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' }).finished;
    swap();
    await new Promise<void>(r => afterNextRender(() => r(), { injector: this.injector }));
    await el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS }).finished;
    el.getAnimations().forEach(a => a.cancel());
  }

  // ------------------------------------------------------------------ input

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      this.turn(event.key === 'ArrowRight' ? 'next' : 'prev');
    }
  }

  private lastWheel = 0;

  /**
   * One wheel step = one turn. The page keeps scrolling normally when the book
   * is not fully in view, or at the very first / last spread.
   */
  onWheel(event: WheelEvent): void {
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 2) {
      return;
    }
    const dir: Dir = delta > 0 ? 'next' : 'prev';
    if (dir === 'next' ? !this.canNext() : !this.canPrev()) {
      return;                                 // at the end: let the page scroll
    }
    const r = this.book().nativeElement.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) {
      return;                                 // not fully in view: let the page scroll
    }
    event.preventDefault();
    const now = performance.now();
    if (now - this.lastWheel < WHEEL_THROTTLE_MS) {
      return;
    }
    this.lastWheel = now;
    this.turn(dir);
  }

  // --------------------------------------------------------------- dragging

  private drag: {
    id: number; x0: number; y0: number; captured: boolean;
    zone: Dir | null; flip: Flip | null; span: number; p: number;
  } | null = null;

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.busy || this.flip() || this.pending) {
      return;
    }
    const rect = this.spread().nativeElement.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    let zone: Dir | null = null;
    if (this.single()) {
      zone = null;                            // phones: swipe anywhere, direction from the movement
    } else if (x > 1 - EDGE_ZONE / 2) {
      zone = 'next';                          // outer edge of the right page
    } else if (x < EDGE_ZONE / 2) {
      zone = 'prev';                          // outer edge of the left page
    } else {
      return;
    }
    const span = this.single() ? rect.width : rect.width * 0.75;
    this.drag = { id: event.pointerId, x0: event.clientX, y0: event.clientY, captured: false, zone, flip: null, span, p: 0 };
  }

  onPointerMove(event: PointerEvent): void {
    const d = this.drag;
    if (!d || event.pointerId !== d.id) {
      return;
    }
    const dx = event.clientX - d.x0;
    if (!d.captured) {
      if (Math.hypot(dx, event.clientY - d.y0) <= DRAG_THRESHOLD_PX) {
        return;                               // still a click (links keep working)
      }
      if (this.single() && Math.abs(event.clientY - d.y0) > Math.abs(dx)) {
        this.drag = null;                     // vertical: the page is scrolling
        return;
      }
      const dir: Dir = d.zone ?? (dx < 0 ? 'next' : 'prev');
      const target = this.neighbour(dir);
      if (!target || this.reducedMotion) {
        // Needs another results page, or reduced motion: no partial turn, just turn on release.
        d.zone = dir;
        d.captured = true;
        this.book().nativeElement.setPointerCapture(event.pointerId);
        return;
      }
      d.captured = true;
      d.zone = dir;
      this.book().nativeElement.setPointerCapture(event.pointerId);
      d.flip = this.buildFlip(dir, this.refsAt(this.pos()), this.refsAt(target));
      this.flip.set(d.flip);
    }
    // Follow the pointer: dragging towards the spine turns the page.
    const moved = d.zone === 'next' ? -dx : dx;
    d.p = Math.max(0, Math.min(1, moved / d.span));
    if (d.flip && this.leaf()) {
      this.applyFrame(d.flip, d.p);
    }
  }

  onPointerUp(event: PointerEvent): void {
    const d = this.drag;
    if (!d || event.pointerId !== d.id) {
      return;
    }
    this.drag = null;
    if (!d.captured) {
      return;
    }
    if (!d.flip) {
      // No partial turn was shown: a long enough swipe turns the page.
      if (Math.abs(event.clientX - d.x0) > 40 && d.zone) {
        this.turn(d.zone);
      }
      return;
    }
    // Past halfway: finish the turn; otherwise the page falls back.
    this.animate(d.flip, d.p, d.p > 0.5 ? 1 : 0);
  }
}
