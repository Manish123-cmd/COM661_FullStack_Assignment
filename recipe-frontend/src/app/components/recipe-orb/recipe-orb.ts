import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Recipe } from '../../models/recipe';
import { formatMinutes, titleCase } from '../../utils/text';

const TILES_DESKTOP = 70;
const TILES_PHONE = 40;        // fewer tiles on the small phone globe
const GOLDEN_ANGLE = 2.39996;  // radians
const AUTO_SPIN = 0.006;       // degrees per ms (6°/s)
const DRAG_SPEED = 0.35;       // degrees per pixel dragged
const DRAG_THRESHOLD_PX = 6;
const MAX_TILT = 60;
const FRICTION_MS = 450;       // inertia: velocity falls to 1/e in this time

interface Tile {
  id: number;
  title: string;
  time: string;
  transform: string;
}

/**
 * Interactive 3D globe of recipe tiles (CSS 3D, no library).
 * Tiles sit on a sphere (Fibonacci distribution); only the front half shows.
 * Drag to spin (with inertia), arrow keys rotate it, it turns slowly by itself
 * when idle. Clicking a recipe tile opens that recipe.
 */
@Component({
  selector: 'app-recipe-orb',
  imports: [RouterLink],
  templateUrl: './recipe-orb.html',
  styleUrl: './recipe-orb.css',
})
export class RecipeOrb {
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private destroyRef = inject(DestroyRef);

  recipes = input<Recipe[]>([]);
  loading = input(false);
  error = input<string | null>(null);

  retry = output<void>();
  getStarted = output<void>();
  /** "Skip the list of recipes" link: the page moves focus past the globe. */
  skipList = output<void>();

  /** Phones get fewer tiles (decided by a media query, updated on resize). */
  compact = signal(false);

  tiles = computed<Tile[]>(() => buildTiles(this.recipes(), this.compact() ? TILES_PHONE : TILES_DESKTOP));

  private sphere = viewChild<ElementRef<HTMLElement>>('sphere');
  private stage = viewChild<ElementRef<HTMLElement>>('stage');

  // Rotation state lives outside signals: the animation loop writes one
  // transform per frame and never re-renders the tiles.
  private rx = -14;
  private ry = 0;
  /** Starting tilt, set once in the template; afterwards the loop writes the transform. */
  readonly initialTransform = 'rotateX(-14deg) rotateY(0deg)';
  private vx = 0;
  private vy = 0;
  private dragging = false;
  private hovering = false;
  private onScreen = true;
  private reducedMotion = false;
  private raf = 0;
  private lastTime = 0;
  private suppressClick = false;
  private pointer: { id: number; startX: number; startY: number; x: number; y: number; t: number; captured: boolean } | null = null;

  constructor() {
    afterNextRender(() => {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const phone = window.matchMedia('(max-width: 575.98px)');
      this.compact.set(phone.matches);
      const onPhoneChange = (e: MediaQueryListEvent) => this.compact.set(e.matches);
      phone.addEventListener('change', onPhoneChange);

      // Pause everything while the globe is off-screen.
      const observer = new IntersectionObserver(([entry]) => {
        this.onScreen = entry.isIntersecting;
        this.onScreen ? this.start() : this.stop();
      });
      observer.observe(this.host.nativeElement);

      this.destroyRef.onDestroy(() => {
        phone.removeEventListener('change', onPhoneChange);
        observer.disconnect();
        this.stop();
      });
    });
  }

  // ------------------------------------------------------------ animation

  private start(): void {
    if (this.raf || this.reducedMotion) {
      this.apply();
      return;
    }
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number): void => {
    const dt = Math.min(64, now - this.lastTime);
    this.lastTime = now;
    if (!this.dragging) {
      if (Math.abs(this.vx) > 0.0005 || Math.abs(this.vy) > 0.0005) {
        // Inertia after a drag, slowing down.
        this.ry += this.vy * dt;
        this.rx = clampTilt(this.rx + this.vx * dt);
        const decay = Math.exp(-dt / FRICTION_MS);
        this.vx *= decay;
        this.vy *= decay;
      } else if (!this.hovering) {
        this.ry += AUTO_SPIN * dt; // idle auto-rotation
      }
    }
    this.apply();
    this.raf = requestAnimationFrame(this.frame);
  };

  private apply(): void {
    const el = this.sphere()?.nativeElement;
    if (el) {
      el.style.transform = `rotateX(${this.rx.toFixed(2)}deg) rotateY(${this.ry.toFixed(2)}deg)`;
    }
  }

  // --------------------------------------------------------------- input

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    this.pointer = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY,
      x: event.clientX, y: event.clientY, t: performance.now(), captured: false,
    };
    this.vx = this.vy = 0;
  }

  onPointerMove(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || event.pointerId !== p.id) {
      return;
    }
    if (!p.captured) {
      if (Math.hypot(event.clientX - p.startX, event.clientY - p.startY) <= DRAG_THRESHOLD_PX) {
        return; // still a click: no capture yet, so the click reaches the tile
      }
      p.captured = true;
      this.dragging = true;
      this.stage()?.nativeElement.setPointerCapture(event.pointerId);
      this.stage()?.nativeElement.classList.add('is-dragging');
    }
    const now = performance.now();
    const dt = Math.max(1, now - p.t);
    const dRy = (event.clientX - p.x) * DRAG_SPEED;
    const dRx = -(event.clientY - p.y) * DRAG_SPEED;
    this.ry += dRy;
    this.rx = clampTilt(this.rx + dRx);
    this.vy = dRy / dt;
    this.vx = dRx / dt;
    p.x = event.clientX;
    p.y = event.clientY;
    p.t = now;
    this.apply();
  }

  onPointerUp(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || event.pointerId !== p.id) {
      return;
    }
    this.pointer = null;
    if (!p.captured) {
      return; // plain click: handled by onClick
    }
    this.dragging = false;
    this.stage()?.nativeElement.classList.remove('is-dragging');
    // No fling if the pointer stopped before letting go, or with reduced motion.
    if (this.reducedMotion || performance.now() - p.t > 80) {
      this.vx = this.vy = 0;
    }
    // The browser may still fire a click after a drag: ignore it.
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false));
  }

  onPointerEnter(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.hovering = true;
    }
  }

  onPointerLeave(): void {
    this.hovering = false;
  }

  onClick(event: MouseEvent): void {
    if (this.suppressClick) {
      return;
    }
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-tile]');
    if (!el) {
      return;
    }
    const tile = this.tiles()[Number(el.dataset['tile'])];
    if (tile) {
      this.router.navigate(['/recipes', tile.id]);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [0, -20],
      ArrowRight: [0, 20],
      ArrowUp: [15, 0],
      ArrowDown: [-15, 0],
    };
    const step = steps[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    this.vx = this.vy = 0;
    this.rx = clampTilt(this.rx + step[0]);
    this.ry += step[1];
    this.apply();
  }

  onSkipList(event: Event): void {
    event.preventDefault();
    this.skipList.emit();
  }
}

function clampTilt(value: number): number {
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, value));
}

/** Spread `count` recipe tiles over a sphere (Fibonacci distribution). */
function buildTiles(recipes: Recipe[], count: number): Tile[] {
  const total = Math.min(recipes.length, count);
  return Array.from({ length: total }, (_, i) => {
    // Spread the chosen recipes evenly through the whole list.
    const recipe = recipes[Math.floor((i * recipes.length) / total)];
    const y = 1 - (2 * (i + 0.5)) / total;
    const r = Math.sqrt(1 - y * y);
    const phi = i * GOLDEN_ANGLE;
    const x = Math.cos(phi) * r;
    const z = Math.sin(phi) * r;
    const theta = (Math.atan2(x, z) * 180) / Math.PI;
    const lat = (Math.asin(y) * 180) / Math.PI;
    return {
      id: recipe.recipe_id,
      title: titleCase(recipe.name),
      time: formatMinutes(recipe.minutes),
      // --orb-lift is 12px on hover (CSS), so the tile moves out of the sphere.
      transform: `rotateY(${theta.toFixed(2)}deg) rotateX(${lat.toFixed(2)}deg) translateZ(calc(var(--orb-r) + var(--orb-lift, 0px)))`,
    };
  });
}
