import {
  Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, signal, viewChild,
} from '@angular/core';

import { Draggable, REDUCED_MOTION_OK, gsap } from '../../animation/gsap';
import { Icon } from '../icon/icon';
import { RecipeCard } from '../recipe-card/recipe-card';
import { Recipe } from '../../models/recipe';

/**
 * A row of recipe cards you drag sideways (with a throw, via InertiaPlugin),
 * or move one card at a time with the arrows. Kept inside its bounds. Tabbing
 * to a card that is out of view brings it in.
 * With reduced motion it still drags, but without the throw and the easing.
 */
@Component({
  selector: 'app-drag-row',
  imports: [Icon, RecipeCard],
  templateUrl: './drag-row.html',
  styleUrl: './drag-row.css',
})
export class DragRow {
  recipes = input<Recipe[]>([]);
  headingLevel = input<2 | 3>(3);
  label = input('Recipes');

  protected atStart = signal(true);
  protected atEnd = signal(false);

  private viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private track = viewChild.required<ElementRef<HTMLElement>>('track');
  private zone = inject(NgZone);
  private drag: Draggable | null = null;
  private motion = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const mm = gsap.matchMedia();
      mm.add({ motion: REDUCED_MOTION_OK, still: '(prefers-reduced-motion: reduce)' }, ctx => {
        this.motion = !!ctx.conditions?.['motion'];
        return this.zone.runOutsideAngular(() => this.setup());
      });
      destroyRef.onDestroy(() => mm.revert());
    });
  }

  /** Move by one card's width (plus the gap) in the given direction. */
  protected step(dir: -1 | 1): void {
    const track = this.track().nativeElement;
    const first = track.firstElementChild as HTMLElement | null;
    if (!first) {
      return;
    }
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    this.moveTo(this.x() - dir * (first.offsetWidth + gap));
  }

  private setup(): () => void {
    const viewport = this.viewport().nativeElement;
    const track = this.track().nativeElement;

    [this.drag] = Draggable.create(track, {
      type: 'x',
      bounds: viewport,
      inertia: this.motion,
      edgeResistance: 0.85,
      dragClickables: true,      // the cards are links; a drag doesn't click them
      minimumMovement: 6,
      zIndexBoost: false,
      onDrag: () => this.updateEnds(),
      onThrowUpdate: () => this.updateEnds(),
      onThrowComplete: () => this.updateEnds(),
      onRelease: () => this.updateEnds(),
    });

    // Keyboard: tabbing to a clipped card makes the browser scroll the
    // viewport itself. Undo that and move the track by the same amount, so
    // dragging and the arrows keep one position.
    const onScroll = () => {
      const by = viewport.scrollLeft;
      if (by) {
        viewport.scrollLeft = 0;
        this.moveTo(this.x() - by, false);
      }
    };
    viewport.addEventListener('scroll', onScroll);

    // Content or width changes: keep within the new bounds.
    const ro = new ResizeObserver(() => {
      this.drag?.applyBounds(viewport);
      this.updateEnds();
    });
    ro.observe(viewport);
    ro.observe(track);

    return () => {
      viewport.removeEventListener('scroll', onScroll);
      ro.disconnect();
      this.drag?.kill();
      this.drag = null;
      gsap.set(track, { clearProps: 'transform' });
    };
  }

  private x(): number {
    return Number(gsap.getProperty(this.track().nativeElement, 'x')) || 0;
  }

  private minX(): number {
    return Math.min(0, this.viewport().nativeElement.clientWidth - this.track().nativeElement.scrollWidth);
  }

  private moveTo(x: number, animate = this.motion): void {
    const target = gsap.utils.clamp(this.minX(), 0, x);
    const track = this.track().nativeElement;
    const done = () => {
      this.drag?.update();
      this.updateEnds();
    };
    if (animate) {
      gsap.to(track, { x: target, duration: 0.6, ease: 'power3.out', overwrite: true, onUpdate: done });
    } else {
      gsap.set(track, { x: target });
      done();
    }
  }

  private updateEnds(): void {
    const x = this.x();
    const start = x >= -1;
    const end = x <= this.minX() + 1;
    if (start !== this.atStart() || end !== this.atEnd()) {
      this.zone.run(() => {
        this.atStart.set(start);
        this.atEnd.set(end);
      });
    }
  }
}
