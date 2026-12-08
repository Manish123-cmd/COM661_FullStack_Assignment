import { DestroyRef, Directive, ElementRef, afterNextRender, effect, inject, input } from '@angular/core';

import { REDUCED_MOTION_OK, SplitText, fontsReady, gsap } from '../animation/gsap';
import { addSquiggle, removeSquiggle } from '../animation/squiggle';

/**
 * Headline reveal: the heading's lines rise out of masks the first time it
 * scrolls into view, and a word marked `.rf-key` gets a squiggle drawn under it.
 *
 * SplitText rewrites the heading's DOM, which would cut Angular's bindings
 * inside it. So a heading with bound text passes the text in through
 * `[rfRevealText]` (and leaves the element empty); the directive writes it
 * and reveals it again when it changes.
 * With reduced motion nothing is split or hidden.
 */
@Directive({
  selector: '[rfReveal]',
  host: { class: 'rf-reveal' },
})
export class Reveal {
  text = input<string | undefined>(undefined, { alias: 'rfRevealText' });

  private el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private mm: ReturnType<typeof gsap.matchMedia> | undefined;
  private ready = false;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.mm?.revert();
    });

    effect(() => {
      const text = this.text();
      if (text === undefined) {
        return;
      }
      if (this.ready) {
        this.mm?.revert();          // un-split first, then swap the text
        this.el.textContent = text;
        this.start();
      } else {
        this.el.textContent = text;
      }
    });

    afterNextRender(() => {
      fontsReady().then(() => {
        if (this.destroyed) {
          return;
        }
        this.ready = true;
        this.start();
      });
    });
  }

  private start(): void {
    const el = this.el;
    this.mm = gsap.matchMedia();
    this.mm.add(REDUCED_MOTION_OK, () => {
      const split = SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        aria: 'auto',
        autoSplit: true,
        onSplit: self => {
          const key = el.querySelector('.rf-key');
          const path = key ? addSquiggle(el, key) : null;   // measured before the lines move
          const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
          tl.from(self.lines, { yPercent: 110, duration: 0.9, stagger: 0.08, ease: 'expo.out' });
          if (path) {
            tl.from(path, { drawSVG: '0%', duration: 0.8, ease: 'power2.inOut' }, '-=0.45');
          }
          return tl;
        },
      });
      el.classList.add('is-in');
      return () => {
        split.revert();
        removeSquiggle(el);
        el.classList.remove('is-in');
      };
    });
  }
}
