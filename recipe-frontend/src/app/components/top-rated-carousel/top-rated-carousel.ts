import {
  Component, DestroyRef, ElementRef, NgZone, afterRenderEffect, computed, inject, input, output, signal,
  viewChild, viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';

import { REDUCED_MOTION_OK, ScrollTrigger, gsap } from '../../animation/gsap';
import { Reveal } from '../../directives/reveal';
import { Icon } from '../icon/icon';
import { ErrorState } from '../states/error-state';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes, titleCase } from '../../utils/text';

/** One dish in the carousel: the recipe from the API plus its photo. */
export interface TopRatedItem {
  recipe: Recipe;
  image: string;
  alt: string;
}

const SMALL = 0.45;          // a neighbour's size, as a share of the active card
const GAP = 0.07;            // gap between cards, as a share of the active card's width
const MAX_W = 620;           // active card width cap (px)
const STEP_VH = 0.7;         // page scroll per dish, in viewport heights
const ease = gsap.parseEase('power2.inOut');

/**
 * Home "Top rated": a row of dish photos on green. The section pins and each
 * step of scrolling moves to the next dish: the row slides left, the next
 * photo grows into the centre while the last one shrinks away, and the
 * caption crossfades. Arrows, ←/→ and clicking a small photo jump to a dish;
 * clicking the large one opens the recipe.
 * With reduced motion: no pin, just a row you can scroll sideways.
 */
@Component({
  selector: 'app-top-rated-carousel',
  imports: [RouterLink, DecimalPipe, Reveal, Icon, ErrorState],
  templateUrl: './top-rated-carousel.html',
  styleUrl: './top-rated-carousel.css',
})
export class TopRatedCarousel {
  items = input<TopRatedItem[]>([]);
  loading = input(false);
  error = input<string | null>(null);
  retry = output<void>();

  protected active = signal(0);
  protected views = computed(() =>
    this.items().map(item => ({
      ...item,
      id: item.recipe.recipe_id,
      name: titleCase(item.recipe.name),
      rating: averageRating(item.recipe.reviews),
      reviews: item.recipe.reviews.length,
      time: formatMinutes(item.recipe.minutes),
    })),
  );
  protected liveText = computed(() => {
    const v = this.views()[this.active()];
    return v ? `Dish ${this.active() + 1} of ${this.views().length}: ${v.name}` : '';
  });

  private section = viewChild<ElementRef<HTMLElement>>('section');
  private head = viewChild<ElementRef<HTMLElement>>('head');
  private stage = viewChild<ElementRef<HTMLElement>>('stage');
  private bar = viewChild<ElementRef<HTMLElement>>('bar');
  private cards = viewChildren<ElementRef<HTMLElement>>('card');
  private caps = viewChildren<ElementRef<HTMLElement>>('cap');
  private zone = inject(NgZone);
  private router = inject(Router);

  private mm: ReturnType<typeof gsap.matchMedia> | undefined;
  private st: ScrollTrigger | undefined;
  private width = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.mm?.revert());

    // Set up once the photos are on the page.
    afterRenderEffect(() => {
      const count = this.cards().length;
      if (this.mm || count < 2) {
        return;
      }
      this.mm = gsap.matchMedia();
      this.mm.add(REDUCED_MOTION_OK, () => this.zone.runOutsideAngular(() => this.setup()));
    });
  }

  /** Arrows, keys and small photos: go to dish i (scrolls the page to its step). */
  protected goTo(i: number): void {
    const n = this.views().length;
    const target = Math.max(0, Math.min(n - 1, i));
    const st = this.st;
    if (!st) {
      this.cards()[target]?.nativeElement.scrollIntoView({ inline: 'center', block: 'nearest' });
      return;
    }
    window.scrollTo({ top: st.start + ((st.end - st.start) * target) / (n - 1), behavior: 'smooth' });
  }

  /**
   * A small photo jumps to its dish; the large one opens the recipe. The
   * photos are plain links (routerLink would navigate even when a small one
   * is clicked), so in-app navigation happens here. Ctrl/Cmd/Shift-click and
   * middle clicks keep the browser's own behaviour (new tab, new window).
   */
  protected onCardClick(event: MouseEvent, i: number, id: number): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if (this.st && i !== this.active()) {
      this.goTo(i);
    } else {
      this.router.navigate(['/recipes', id]);
    }
  }

  /** Tabbing to a photo brings it to the centre. */
  protected onCardFocus(i: number): void {
    if (this.st && i !== this.active()) {
      this.goTo(i);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      this.goTo(this.active() + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }

  private setup(): () => void {
    const section = this.section()!.nativeElement;
    const cards = this.cards().map(c => c.nativeElement);
    const caps = this.caps().map(c => c.nativeElement);
    const n = cards.length;
    const state = { pos: 0 };
    const render = () => this.layout(cards, caps, state.pos);

    section.classList.add('is-pinned');   // one screen tall, before measuring
    this.measure();
    render();

    const tween = gsap.to(state, {
      pos: n - 1,
      ease: 'none',
      onUpdate: render,
      scrollTrigger: {
        trigger: section,
        pin: true,
        start: 'top top',
        end: () => `+=${window.innerHeight * STEP_VH * n}`,
        scrub: 0.6,
        // inertia off: settle on the nearest dish, never fly past one
        snap: { snapTo: 1 / (n - 1), duration: 0.45, ease: 'power2.inOut', inertia: false },
        invalidateOnRefresh: true,
        onRefresh: () => {
          this.measure();
          render();
        },
      },
    });
    this.st = tween.scrollTrigger;
    ScrollTrigger.refresh();

    return () => {
      this.st = undefined;
      section.classList.remove('is-pinned');
      gsap.set([...cards, ...caps], { clearProps: 'all' });
      this.stage()?.nativeElement.style.removeProperty('--w');
    };
  }

  /** Active card width: as wide as allowed, but the whole section fits one screen. */
  private measure(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const head = this.head()?.nativeElement.offsetHeight ?? 0;
    const bar = this.bar()?.nativeElement.offsetHeight ?? 0;
    const chrome = 88 + 24 + 24 + 24;                 // navbar room, gaps, bottom padding
    const byHeight = (vh - head - bar - chrome) * 1.5;  // 3:2 photos
    const byWidth = vw < 576 ? vw * 0.78 : Math.min(vw * 0.46, MAX_W);
    this.width = Math.max(160, Math.min(byWidth, byHeight));
    this.stage()?.nativeElement.style.setProperty('--w', `${this.width}px`);
  }

  /**
   * Place every card for a scroll position (0 = first dish, n-1 = last).
   * Between two dishes the step is eased, so each move starts and settles
   * gently. Neighbours sit level with the active card's top or bottom edge,
   * alternating, like a loose row of prints.
   */
  private layout(cards: HTMLElement[], caps: HTMLElement[], raw: number): void {
    const n = cards.length;
    const base = Math.min(Math.floor(raw), n - 2);
    const pos = base + ease(Math.min(1, raw - base));
    const w = this.width;
    const small = w * SMALL;
    const h = (w * 2) / 3;
    const gap = w * GAP;
    const near = w / 2 + gap + small / 2;            // centre to the next card's centre
    const lift = ((1 - SMALL) * h) / 2;               // neighbour level with an edge

    cards.forEach((el, i) => {
      const d = i - pos;
      const a = Math.abs(d);
      const side = Math.sign(d);
      gsap.set(el, {
        x: side * (a <= 1 ? a * near : near + (a - 1) * (small + gap)),
        y: (i % 2 ? -1 : 1) * side * Math.min(a, 1) * lift,
        scale: a < 1 ? 1 - (1 - SMALL) * a : SMALL,
        zIndex: 100 - Math.round(a * 10),
      });
    });
    caps.forEach((el, i) => gsap.set(el, { autoAlpha: Math.max(0, 1 - Math.abs(i - pos) * 2.5) }));

    const active = Math.round(raw);
    if (active !== this.active()) {
      this.zone.run(() => this.active.set(active));
    }
  }
}
