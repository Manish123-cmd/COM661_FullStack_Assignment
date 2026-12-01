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
 * Text steps about Recipe Finder fade in on top at set points.
 */
@Component({
  selector: 'app-noodle-scroll',
  imports: [RouterLink],
  templateUrl: './noodle-scroll.html',
  styleUrl: './noodle-scroll.css',
})
export class NoodleScroll {
  /** Number of frames in public/frames/noodle (frame_001.webp ... frame_235.webp). */
  frameCount = input(235);
  /** Folder the frames are served from (relative to the site root). */
  framePath = input('frames/noodle');

  // Size of the source frames and the area of each frame that contains food.
  private readonly frameW = 1440;
  private readonly frameH = 810;
  private readonly foodLeft = 230;
  private readonly foodRight = 1215;
  private readonly background = '#FFFFFF'; // frames are on white, like the logo

  private section = viewChild.required<ElementRef<HTMLElement>>('section');
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private destroyRef = inject(DestroyRef);

  private images: HTMLImageElement[] = [];
  private currentFrame = -1;
  private rafId = 0;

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
      this.preload();

      const onScroll = () => this.requestDraw();
      const onResize = () => {
        this.resizeCanvas();
        this.currentFrame = -1; // force a redraw at the new size
        this.requestDraw();
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
      this.resizeCanvas();
      this.requestDraw();

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        cancelAnimationFrame(this.rafId);
      });
    });
  }

  private frameUrl(i: number): string {
    return `${this.framePath()}/frame_${String(i + 1).padStart(3, '0')}.webp`;
  }

  /** Load the first frame straight away, then the rest in the background. */
  private preload(): void {
    const count = this.frameCount();
    // With reduced motion we only ever show the last frame (the finished plate).
    const order = this.reducedMotion() ? [count - 1] : [0, ...Array.from({ length: count - 1 }, (_, i) => i + 1)];
    this.images = new Array(count);
    for (const i of order) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.loaded.update(n => n + 1);
        if (Math.abs(i - this.targetFrame()) < 3 || i === 0) {
          this.currentFrame = -1;
          this.requestDraw();
        }
      };
      img.src = this.frameUrl(i);
      this.images[i] = img;
    }
  }

  private resizeCanvas(): void {
    const canvas = this.canvas().nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
  }

  /** How far through the section we are, from 0 to 1. */
  private readProgress(): number {
    const rect = this.section().nativeElement.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  private targetFrame(): number {
    if (this.reducedMotion()) {
      return this.frameCount() - 1;
    }
    return Math.round(this.progress() * (this.frameCount() - 1));
  }

  private requestDraw(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.progress.set(this.readProgress());
      this.draw(this.targetFrame());
    });
  }

  /** Draw the wanted frame, or the nearest one that has finished loading. */
  private draw(index: number): void {
    const img = this.nearestLoaded(index);
    if (!img || index === this.currentFrame) {
      return;
    }
    // Remember what is on screen; if we drew a stand-in frame, draw again once the real one loads.
    this.currentFrame = img === this.images[index] ? index : -1;

    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, cw, ch);

    let scale: number;
    let x: number;
    let y: number;
    const foodW = this.foodRight - this.foodLeft;
    const foodCentre = (this.foodLeft + this.foodRight) / 2;
    if (canvas.clientWidth >= 992) {
      // Desktop: text takes the left 40%, the food is fitted into the right 60%.
      const areaLeft = cw * 0.4;
      const areaW = cw - areaLeft;
      scale = Math.min((areaW * 0.94) / foodW, (ch * 0.98) / this.frameH);
      x = areaLeft + areaW / 2 - foodCentre * scale;
      y = (ch - this.frameH * scale) / 2;
    } else if (cw >= ch) {
      // Small landscape screens: centre the food.
      scale = Math.min((cw * 0.95) / foodW, ch / this.frameH);
      x = cw / 2 - foodCentre * scale;
      y = (ch - this.frameH * scale) / 2;
    } else {
      // Portrait (phones): make the food fill the width, place it in the lower part.
      scale = (cw * 0.98) / foodW;
      x = cw / 2 - foodCentre * scale;
      y = ch - this.frameH * scale - ch * 0.04;
    }
    const w = this.frameW * scale;
    const h = this.frameH * scale;
    ctx.drawImage(img, x, y, w, h);
    this.featherEdges(ctx, x, y, w, h, 40 * scale);
  }

  /** Fade the frame's edges into the page so no rectangle outline shows. */
  private featherEdges(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, size: number): void {
    const solid = this.background;
    const clear = this.background + '00';
    const edges: [number, number, number, number, number, number, number, number][] = [
      [x, y, x + size, y, x, y, size, h],                   // left
      [x + w, y, x + w - size, y, x + w - size, y, size, h], // right
      [x, y, x, y + size, x, y, w, size],                   // top
      [x, y + h, x, y + h - size, x, y + h - size, w, size], // bottom
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, solid);
      g.addColorStop(1, clear);
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  private nearestLoaded(index: number): HTMLImageElement | null {
    for (let d = 0; d < this.images.length; d++) {
      for (const i of [index - d, index + d]) {
        const img = this.images[i];
        if (img && img.complete && img.naturalWidth > 0) {
          return img;
        }
      }
    }
    return null;
  }
}
