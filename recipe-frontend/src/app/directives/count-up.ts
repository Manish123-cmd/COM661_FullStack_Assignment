import { DestroyRef, Directive, ElementRef, afterRenderEffect, inject, input } from '@angular/core';

import { REDUCED_MOTION_OK, gsap } from '../animation/gsap';

/**
 * Writes a number into the element, counting up from 0 the first time
 * (GSAP). With reduced motion the final value is shown straight away.
 * The element should be aria-hidden, with the value also given as text.
 *   <span aria-hidden="true" [rfCountUp]="total" [decimals]="1"></span>
 */
@Directive({ selector: '[rfCountUp]' })
export class CountUp {
  value = input.required<number>({ alias: 'rfCountUp' });
  decimals = input(0);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let mm: ReturnType<typeof gsap.matchMedia> | undefined;
    inject(DestroyRef).onDestroy(() => mm?.revert());

    afterRenderEffect(() => {
      const value = this.value();
      const decimals = this.decimals();
      const show = (v: number) =>
        (el.textContent = v.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
      mm?.revert();
      show(value);
      mm = gsap.matchMedia();
      mm.add(REDUCED_MOTION_OK, () => {
        const counter = { v: 0 };
        show(0);
        gsap.to(counter, { v: value, duration: 1.2, ease: 'power2.out', onUpdate: () => show(counter.v) });
        return () => show(value);
      });
    });
  }
}
