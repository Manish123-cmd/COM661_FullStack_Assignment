import { DestroyRef, Directive, ElementRef, NgZone, afterNextRender, inject } from '@angular/core';

import { FINE_POINTER, REDUCED_MOTION_OK, gsap } from '../animation/gsap';

const MAX_TILT = 6;   // degrees
const LIFT = -6;      // px

/**
 * Card tilt: the card turns up to 6° towards the cursor and lifts slightly,
 * then settles when the cursor leaves. Mouse and trackpad only, never with
 * reduced motion.
 */
@Directive({ selector: '[rfTilt]' })
export class Tilt {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const mm = gsap.matchMedia();
      mm.add(`${REDUCED_MOTION_OK} and ${FINE_POINTER}`, () => {
        gsap.set(el, { transformPerspective: 900 });
        const rx = gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3.out' });
        const ry = gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3.out' });
        const lift = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' });
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const nx = (e.clientX - r.left) / r.width - 0.5;    // -0.5 .. 0.5
          const ny = (e.clientY - r.top) / r.height - 0.5;
          ry(nx * 2 * MAX_TILT);
          rx(-ny * 2 * MAX_TILT);
          lift(LIFT);
        };
        const leave = () => {
          rx(0);
          ry(0);
          lift(0);
        };
        zone.runOutsideAngular(() => {
          el.addEventListener('pointermove', move);
          el.addEventListener('pointerleave', leave);
        });
        return () => {
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerleave', leave);
          gsap.set(el, { clearProps: 'transform' });
        };
      });
      destroyRef.onDestroy(() => mm.revert());
    });
  }
}
