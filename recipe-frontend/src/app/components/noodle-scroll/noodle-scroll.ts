import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Scroll-driven frame animation ("scrollytelling").
 *
 * The section is several screens tall. While you scroll through it, a sticky
 * <canvas> stays on screen and shows the frame that matches how far you have
 * scrolled: scroll down = the animation moves forward, scroll up = it rewinds.
 * The shown position glides towards the scroll position, so the animation stays
 * smooth even when the mouse wheel jumps.
 *
 * Two frame sets are served: `hd` (1.5x, for desktops and sharp screens) and
 * `sd` (0.8x, for phones), each in public/frames/noodle/<set>/frame_001.webp ...
 */
@Component({
  selector: 'app-noodle-scroll',
  imports: [RouterLink],
  templateUrl: './noodle-scroll.html',
  styleUrl: './noodle-scroll.css',
})
export class NoodleScroll {
  /** Number of frames in each set. */
  frameCount = input(118);
  /** Folder the frame sets are served from (relative to the site root). */
  framePath = input('frames/noodle');

  // Geometry of the frames in "source" units (the original 1x video pixels).
  private readonly frameW = 1040;
  private readonly frameH = 810;
  private readonly foodLeft = 30;
  private readonly foodRight = 1015;
  private readonly background = '#FFFFFF';
  private readonly sets = [
    { name: 'sd', scale: 0.8 },
    { name: 'hd', scale: 1.5 },
  ];

  private section = viewChild.required<ElementRef<HTMLElement>>('section');
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private destroyRef = inject(DestroyRef);

  private images: HTMLImageElement[] = [];
  private setName = '';
  private drawnFrame = -1;
  private rafId = 0;
  private shown = 0; // the progress currently on screen (glides towards the scroll position)

  progress = signal(0);              // 0 at the top of the section, 1 at the bottom
  loaded = signal(0);                // frames downloaded so far
  reducedMotion = signal(false);

  // The text steps shown over the animation, each owning a slice of the scroll.
  readonly steps = [
    {
      from: 0,
      to: 0.24,
      eyebrow: 'Start with what you have',
      title: 'Search by ingredient.',
      text: 'Type what is in your fridge and Recipe Finder searches 110 real recipes for it.',
    },
    {
      from: 0.24,
      to: 0.5,
      eyebrow: 'Nothing left out',
      title: 'Every ingredient. Every step.',
      text: 'Full ingredient lists, step-by-step methods and nutrition for every recipe.',
    },
    {
      from: 0.5,
      to: 0.74,
      eyebrow: 'On your schedule',
      title: 'Ready when you are.',
      text: 'Filter by cooking time or tags like vegetarian, easy or low-carb.',
    },
  ];

  activeStep = computed(() => {
    const p = this.progress();
    return this.steps.findIndex(s => p >= s.from && p < s.to);
  });
  showFinale = computed(() => this.progress() >= 0.74);
  loadingPercent = computed(() => Math.round((this.loaded() / this.frameCount()) * 100));

  constructor() {
    afterNextRender(() => {
      this.reducedMotion.set(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.resizeCanvas();
      this.loadSet(this.pickSet());
      this.shown = this.readProgress();
      this.tick();

      const onScroll = () => this.tick();
      const onResize = () => {
        this.resizeCanvas();
        const set = this.pickSet();
        if (set !== this.setName && set === 'hd') {
          this.loadSet(set); // only ever upgrade, never re-download the smaller set
        }
        this.drawnFrame = -1;
        this.tick();
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        cancelAnimationFrame(this.rafId);
        this.images.forEach(img => (img.src = ''));
      });
    });
  }

  // ---------------------------------------------------------------- loading

  /** Use the small set when the food is drawn smaller than ~0.85x the source pixels. */
  private pickSet(): string {
    const { scale } = this.layout(this.canvas().nativeElement);
    return scale > 0.85 ? 'hd' : 'sd';
  }

  private loadSet(name: string): void {
    this.setName = name;
    this.loaded.set(0);
    const count = this.frameCount();
    // With reduced motion we only ever show the last frame (the finished plate).
    const order = this.reducedMotion()
      ? [count - 1]
      : [0, count - 1, ...Array.from({ length: count - 2 }, (_, i) => i + 1)];
    const images: HTMLImageElement[] = new Array(count);
    for (const i of order) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (this.setName !== name) {
          return;
        }
        this.loaded.update(n => n + 1);
        this.drawnFrame = -1;
        this.tick();
      };
      img.src = `${this.framePath()}/${name}/frame_${String(i + 1).padStart(3, '0')}.webp`;
      images[i] = img;
    }
    this.images = images;
    this.drawnFrame = -1;
  }

  // -------------------------------------------------------------- animation

  /** How far through the section the page is scrolled, from 0 to 1. */
  private readProgress(): number {
    const rect = this.section().nativeElement.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  /** Move the shown position towards the scroll position, then draw. */
  private tick(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      const target = this.reducedMotion() ? 1 : this.readProgress();
      const diff = target - this.shown;
      this.shown = Math.abs(diff) < 0.0005 ? target : this.shown + diff * 0.18;
      this.progress.set(this.shown);
      this.draw(Math.round(this.shown * (this.frameCount() - 1)));
      if (this.shown !== target) {
        this.tick(); // keep gliding until we arrive
      }
    });
  }

  private resizeCanvas(): void {
    const canvas = this.canvas().nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
  }

  /** Where the frame goes on the canvas, in canvas pixels per source pixel. */
  private layout(canvas: HTMLCanvasElement): { scale: number; x: number; y: number } {
    const cw = canvas.width;
    const ch = canvas.height;
    const foodW = this.foodRight - this.foodLeft;
    const foodCentre = (this.foodLeft + this.foodRight) / 2;
    if (canvas.clientWidth >= 992) {
      // Desktop: text takes the left 40%, the food is fitted into the right 60%.
      const areaLeft = cw * 0.4;
      const areaW = cw - areaLeft;
      const scale = Math.min((areaW * 0.94) / foodW, (ch * 0.98) / this.frameH);
      return { scale, x: areaLeft + areaW / 2 - foodCentre * scale, y: (ch - this.frameH * scale) / 2 };
    }
    if (cw >= ch) {
      // Small landscape screens: centre the food.
      const scale = Math.min((cw * 0.95) / foodW, ch / this.frameH);
      return { scale, x: cw / 2 - foodCentre * scale, y: (ch - this.frameH * scale) / 2 };
    }
    // Portrait (phones): make the food fill the width, place it in the lower part.
    const scale = (cw * 0.98) / foodW;
    return { scale, x: cw / 2 - foodCentre * scale, y: ch - this.frameH * scale - ch * 0.04 };
  }

  /** Draw the wanted frame, or the nearest one that has finished loading. */
  private draw(index: number): void {
    const found = this.nearestLoaded(index);
    if (!found || found.index === this.drawnFrame) {
      return;
    }
    this.drawnFrame = found.index === index ? index : -1;

    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const { scale, x, y } = this.layout(canvas);
    ctx.drawImage(found.img, x, y, this.frameW * scale, this.frameH * scale);
  }

  private nearestLoaded(index: number): { img: HTMLImageElement; index: number } | null {
    for (let d = 0; d < this.images.length; d++) {
      for (const i of [index - d, index + d]) {
        const img = this.images[i];
        if (img && img.complete && img.naturalWidth > 0) {
          return { img, index: i };
        }
      }
    }
    return null;
  }
}
