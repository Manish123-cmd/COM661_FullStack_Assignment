import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { ScrollTrigger, gsap, preloadImages, refreshOnLayoutChange } from '../../animation/gsap';

/** Rich No Boil Lasagne: the recipe the pictures show. */
const RECIPE_ID = 326416;

/** Announced (visually hidden) as the dish reaches each stage. */
const STAGE_NAMES = ['Empty dish', 'Sauce and noodles', 'Cheese layer', 'Second layer', 'Baked', 'Sliced'];
const STAGES = STAGE_NAMES.length;
const REVEALS = STAGES - 1;

/** Timeline units: each reveal takes 1, with a 0.3 hold between stages (0.15 on each side). */
const REVEAL = 1;
const HALF_HOLD = 0.15;
const SEGMENT = REVEAL + 2 * HALF_HOLD;

/** The -sm images are used below this width (matches the <source> media query). */
const SMALL_QUERY = '(max-width: 767.98px)';

/**
 * Home page section "How a lasagne comes together". The section is pinned for
 * five screens of scrolling while one scrubbed GSAP timeline builds the dish:
 * noodles wipe in, cheese spreads from the centre, sauce pours from the top,
 * it bakes, then a slice is lifted. Scrolling snaps to whole stages. With
 * reduced motion there is no pin: the finished dish is simply shown.
 */
@Component({
  selector: 'app-lasagne-layers',
  imports: [RouterLink],
  templateUrl: './lasagne-layers.html',
  styleUrl: './lasagne-layers.css',
})
export class LasagneLayers {
  private destroyRef = inject(DestroyRef);

  readonly recipeId = RECIPE_ID;
  readonly numbers = Array.from({ length: STAGES }, (_, i) => i + 1);

  /** Index (0-5) of the stage on screen. */
  private stage = signal(0);
  stageName = signal(STAGE_NAMES[0]);
  /** True on the last stage: the dish then works as a link. */
  finished = signal(false);

  private section = viewChild.required<ElementRef<HTMLElement>>('section');
  private dish = viewChild.required<ElementRef<HTMLElement>>('dish');
  private stack = viewChild.required<ElementRef<HTMLElement>>('stack');
  private shadow = viewChild.required<ElementRef<HTMLElement>>('shadow');
  private glow = viewChild.required<ElementRef<HTMLElement>>('glow');
  private layers = viewChildren<ElementRef<HTMLImageElement>>('layer');

  constructor() {
    afterNextRender(() => {
      let mm: gsap.MatchMedia | null = null;
      let destroyed = false;
      const stopWatching = refreshOnLayoutChange();

      this.destroyRef.onDestroy(() => {
        destroyed = true;
        stopWatching();
        mm?.revert();
      });

      const small = window.matchMedia(SMALL_QUERY).matches;
      const urls = this.numbers.map(n => `images/lasagne/step-${n}${small ? '-sm' : ''}.webp`);

      // Build the timeline only once every layer is loaded, so nothing pops in.
      preloadImages(urls).then(() => {
        if (destroyed) {
          return;
        }
        mm = gsap.matchMedia();
        mm.add('(prefers-reduced-motion: no-preference)', () => this.animate());
        mm.add('(prefers-reduced-motion: reduce)', () => this.showFinished());
        ScrollTrigger.refresh();
      });
    });
  }

  private setStage(index: number): void {
    if (index !== this.stage()) {
      this.stage.set(index);
      this.stageName.set(STAGE_NAMES[index]);
      this.finished.set(index === STAGES - 1);
    }
  }

  /** Reduced motion: no pin and no scrub, just the finished dish. */
  private showFinished(): void {
    const imgs = this.layers().map(l => l.nativeElement);
    gsap.set(imgs.slice(1), { opacity: 1 });
    this.setStage(STAGES - 1);
  }

  private animate(): void {
    const imgs = this.layers().map(l => l.nativeElement);
    const [, noodles, cheese, sauce, baked, sliced] = imgs;
    const dish = this.dish().nativeElement;
    const stack = this.stack().nativeElement;
    const shadow = this.shadow().nativeElement;
    const glow = this.glow().nativeElement;

    // Start states (gsap.set, so the matchMedia revert restores the CSS).
    gsap.set(imgs.slice(1), { opacity: 1 });
    gsap.set(noodles, { clipPath: 'inset(0% 100% 0% 0%)' });
    gsap.set(cheese, { clipPath: 'circle(0% at 50% 50%)' });
    gsap.set(sauce, { clipPath: 'inset(0% 0% 100% 0%)' });
    gsap.set([baked, sliced], { opacity: 0 });
    gsap.set(dish, { rotateX: 18, rotateZ: -3, scale: 0.92 }); // perspective comes from .ll-stage
    gsap.set(shadow, { xPercent: -50, scale: 0.88 });
    gsap.set(glow, { xPercent: -50, yPercent: -50, opacity: 0 });
    gsap.set(stack, { transformOrigin: '80% 60%', filter: 'saturate(1) brightness(1)' });
    this.setStage(0);

    const total = REVEALS * SEGMENT;
    /** Start time of reveal k (1-5): after the previous stage's hold. */
    const at = (k: number) => (k - 1) * SEGMENT + HALF_HOLD;

    const tl = gsap.timeline({
      defaults: { ease: 'power1.inOut', duration: REVEAL },
      scrollTrigger: {
        trigger: this.section().nativeElement,
        start: 'top top',
        end: '+=500%',
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        // Snap points sit in the middle of each hold, so a whole stage shows.
        // It moves on to the next stage in the scroll direction; inertia: false
        // makes a fast flick stop at that stage instead of skipping several.
        snap: { snapTo: 1 / REVEALS, duration: 0.4, ease: 'power1.inOut', inertia: false },
        onUpdate: self => this.setStage(Math.round(self.progress * REVEALS)),
      },
    });

    // Depth: the dish tilts flat and grows over the whole timeline; the shadow follows.
    tl.to(dish, { rotateX: 0, rotateZ: 0, scale: 1, ease: 'none', duration: total }, 0);
    tl.to(shadow, { scale: 1, ease: 'none', duration: total }, 0);

    // 1 → 2: noodles laid left to right.
    tl.to(noodles, { clipPath: 'inset(0% 0% 0% 0%)' }, at(1));
    // 2 → 3: cheese spreads out from the middle.
    tl.to(cheese, { clipPath: 'circle(75% at 50% 50%)' }, at(2));
    // 3 → 4: sauce poured from the top down.
    tl.to(sauce, { clipPath: 'inset(0% 0% 0% 0%)' }, at(3));
    // 4 → 5: baking: the top browns while the dish warms and an oven glow comes and goes.
    tl.to(baked, { opacity: 1 }, at(4));
    tl.to(stack, { filter: 'saturate(1.15) brightness(1.05)', duration: REVEAL / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, at(4));
    tl.to(glow, { opacity: 1, duration: REVEAL / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, at(4));
    // 5 → 6: a slice is lifted; the view moves in towards it.
    tl.to(sliced, { opacity: 1 }, at(5));
    tl.to(stack, { scale: 1.06 }, at(5));

    // Pad the end so the last stage gets its hold too (total = 5 segments).
    tl.set({}, {}, total);
  }
}
