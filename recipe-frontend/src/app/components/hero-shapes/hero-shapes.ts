import { Component, DestroyRef, ElementRef, afterNextRender, inject, viewChildren } from '@angular/core';

import { FINE_POINTER, REDUCED_MOTION_OK, gsap } from '../../animation/gsap';

/** Per shape: how far it follows the cursor (px), how fast it rises on scroll, idle timing. */
interface ShapeMotion {
  follow: number;
  rise: number;
  bob: number;
  spin: number;
  duration: number;
}

const MOTION: Record<string, ShapeMotion> = {
  hat: { follow: 22, rise: 70, bob: 10, spin: 6, duration: 4.2 },
  noodle: { follow: 30, rise: 120, bob: 12, spin: 10, duration: 5.6 },
  basil: { follow: 14, rise: 50, bob: 8, spin: 12, duration: 3.4 },
  tomato: { follow: 10, rise: 40, bob: 6, spin: 18, duration: 6 },
  peas: { follow: 26, rise: 100, bob: 9, spin: 8, duration: 3.8 },
};

/**
 * Floating food shapes around the home headline (drawn here as inline SVG in
 * the site palette). Three nested layers per shape, so motions never fight
 * over one transform: the outer layer rises and fades on scroll, the middle
 * one follows the cursor (mouse only), the inner one bobs and turns.
 * Decorative: hidden from screen readers. Nothing moves with reduced motion.
 */
@Component({
  selector: 'app-hero-shapes',
  templateUrl: './hero-shapes.html',
  styleUrl: './hero-shapes.css',
  host: { 'aria-hidden': 'true' },
})
export class HeroShapes {
  private destroyRef = inject(DestroyRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private shapes = viewChildren<ElementRef<HTMLElement>>('shape');

  constructor() {
    afterNextRender(() => {
      const mm = gsap.matchMedia();
      const section = this.host.nativeElement.closest('section') ?? this.host.nativeElement;
      const els = this.shapes().map(s => s.nativeElement);

      mm.add(REDUCED_MOTION_OK, () => {
        for (const outer of els) {
          const m = MOTION[outer.dataset['shape'] ?? ''] ?? MOTION['hat'];
          const middle = outer.firstElementChild as HTMLElement;
          const inner = middle.firstElementChild as HTMLElement;

          // Entrance, after the headline's letters (~0.6 s in).
          gsap.from(middle, { opacity: 0, scale: 0.6, duration: 0.9, ease: 'back.out(1.7)', delay: 0.6 + Math.random() * 0.4 });

          // Idle: bob and turn, each at its own pace.
          gsap.to(inner, {
            y: -m.bob, rotation: m.spin, duration: m.duration / 2,
            ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -Math.random() * m.duration,
          });

          // Scroll: rise at its own speed while the photos land (the hero's
          // sticky part), and be gone by the time the last one is down.
          gsap.timeline({
            scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: true },
          })
            .to(outer, { y: -m.rise, ease: 'none', duration: 1 }, 0)
            .to(outer, { opacity: 0, ease: 'none', duration: 0.4 }, 0.6);
        }
      });

      // Cursor follow: mouse and trackpad only.
      mm.add(`${REDUCED_MOTION_OK} and ${FINE_POINTER}`, () => {
        const movers = els.map(outer => {
          const m = MOTION[outer.dataset['shape'] ?? ''] ?? MOTION['hat'];
          const middle = outer.firstElementChild as HTMLElement;
          return {
            m,
            x: gsap.quickTo(middle, 'x', { duration: 0.9, ease: 'power3.out' }),
            y: gsap.quickTo(middle, 'y', { duration: 0.9, ease: 'power3.out' }),
          };
        });
        const onMove = (e: PointerEvent) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          for (const s of movers) {
            s.x(nx * 2 * s.m.follow);
            s.y(ny * 2 * s.m.follow);
          }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
      });

      this.destroyRef.onDestroy(() => mm.revert());
    });
  }
}
