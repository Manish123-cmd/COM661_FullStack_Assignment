import {
  Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, input, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { REDUCED_MOTION_OK, ScrollTrigger, gsap } from '../../animation/gsap';
import { Recipe } from '../../models/recipe';

const COUNT = 12;
const MAX_NAME = 26;          // long names make the band unreadable at this size
const SPEED = 70;             // px per second at rest
const MAX_BOOST = 8;          // extra speed multiplier from a fast scroll
const VELOCITY_PER_BOOST = 120; // px/s of page scroll for each 1x of extra speed

/**
 * A deep-green band of huge recipe names that scrolls sideways forever. It
 * speeds up with the page's scroll velocity, follows the scroll direction and
 * slows to a stop under the mouse. Decorative copy is hidden from screen
 * readers, and the same recipes are listed as links for them instead.
 */
@Component({
  selector: 'app-recipe-marquee',
  imports: [RouterLink],
  templateUrl: './recipe-marquee.html',
  styleUrl: './recipe-marquee.css',
})
export class RecipeMarquee {
  recipes = input<Recipe[]>([]);

  protected names = computed(() =>
    this.recipes()
      .filter(r => r.name.length <= MAX_NAME)
      .slice(0, COUNT),
  );

  private band = viewChild.required<ElementRef<HTMLElement>>('band');
  private track = viewChild.required<ElementRef<HTMLElement>>('track');
  private zone = inject(NgZone);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const mm = gsap.matchMedia();
      mm.add(REDUCED_MOTION_OK, () => this.zone.runOutsideAngular(() => this.run()));
      destroyRef.onDestroy(() => mm.revert());
    });
  }

  private run(): () => void {
    const band = this.band().nativeElement;
    const track = this.track().nativeElement;
    const setX = gsap.quickSetter(track, 'x', 'px') as (v: number) => void;

    let loop = 0;           // width of one copy of the names
    const measure = () => (loop = track.scrollWidth / 2);
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    measure();

    let x = 0;
    let dir = 1;            // 1: names move left (scrolling down), -1: right
    let boost = 0;
    let hover = 0;          // 0..1, eased
    let hovering = false;
    let visible = false;

    const tick = (_time: number, dt: number) => {
      if (!visible || !loop) {
        return;
      }
      const frames = dt / (1000 / 60);   // same feel at any frame rate
      hover += ((hovering ? 1 : 0) - hover) * (1 - Math.pow(0.92, frames));
      boost *= Math.pow(0.95, frames);
      x -= dir * (1 + boost) * (1 - hover) * SPEED * (dt / 1000);
      x = gsap.utils.wrap(-loop, 0, x);
      setX(x);
    };
    gsap.ticker.add(tick);

    const st = ScrollTrigger.create({
      trigger: band,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: self => (visible = self.isActive),
      onUpdate: self => {
        dir = self.direction;
        boost = Math.min(MAX_BOOST, Math.max(boost, Math.abs(self.getVelocity()) / VELOCITY_PER_BOOST));
      },
    });
    visible = st.isActive;

    const enter = () => (hovering = true);
    const leave = () => (hovering = false);
    band.addEventListener('pointerenter', enter);
    band.addEventListener('pointerleave', leave);

    return () => {
      gsap.ticker.remove(tick);
      ro.disconnect();
      st.kill();
      band.removeEventListener('pointerenter', enter);
      band.removeEventListener('pointerleave', leave);
      gsap.set(track, { clearProps: 'transform' });
    };
  }
}
