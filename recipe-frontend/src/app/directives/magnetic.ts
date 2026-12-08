import { DestroyRef, Directive, ElementRef, NgZone, afterNextRender, inject } from '@angular/core';

import { FINE_POINTER, REDUCED_MOTION_OK, gsap } from '../animation/gsap';

const MAX_PULL = 8;      // px the button moves towards the cursor, at most
const STRENGTH = 0.35;   // share of the cursor's offset from the centre

/**
 * Magnetic call-to-action: the button leans a few pixels towards the cursor
 * and springs back when it leaves. Mouse and trackpad only, never with
 * reduced motion. Listeners run outside Angular, so no change detection.
 */
@Directive({ selector: '[rfMagnetic]' })
export class Magnetic {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const mm = gsap.matchMedia();
      mm.add(`${REDUCED_MOTION_OK} and ${FINE_POINTER}`, () => {
        const x = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3.out' });
        const y = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3.out' });
        const clamp = gsap.utils.clamp(-MAX_PULL, MAX_PULL);
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          x(clamp((e.clientX - (r.left + r.width / 2)) * STRENGTH));
          y(clamp((e.clientY - (r.top + r.height / 2)) * STRENGTH));
        };
        const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.35)', overwrite: true });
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
