import {
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { Recipe, averageRating } from '../../models/recipe';
import { SHELF_BOOKS, SHELF_CATEGORIES, ShelfBook, ShelfCategory } from '../../config/cookbook-shelf';
import { formatMinutes } from '../../utils/text';
import { Icon } from '../icon/icon';
import { Magnetic } from '../../directives/magnetic';

/** One cookbook: the shelf entry plus what the recipe data says about it. */
export interface OrbitBook extends ShelfBook {
  minutes: string | null;
  ingredientCount: number | null;
  stepCount: number | null;
  rating: number | null;
  reviewCount: number;
  /** "Made with tomatoes, fresh corn, basil and balsamic vinegar." */
  note: string | null;
  firstIngredients: string[];
}

// ------------------------------------------------------------------ physics

type Key = 'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 's' | 'o' | 'open';
const KEYS: Key[] = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'o', 'open'];
const STIFF: Record<Key, number> = { x: 120, y: 120, z: 140, rx: 160, ry: 160, rz: 120, s: 170, o: 90, open: 110 };
const DAMP: Record<Key, number> = { x: 17, y: 17, z: 20, rx: 18, ry: 18, rz: 15, s: 21, o: 19, open: 20 };
const SUBSTEPS = 4;
const MAX_DT = 0.033;

/** Each book's resting tilt on the ring (degrees). */
const BASE_TILT = [-8, 6, -4, 7, -6, 4, -9, 5, -3, 8, -6, 3];
const DRIFT = 0.035;            // ring drift, rad/s
const PHASE_DECAY = 0.93;       // per frame
const CLICK_SLOP = 6;           // px: less movement than this is a click
const PHONE = '(max-width: 759.98px)';
const THROW_TOASTS = ['Nice throw', 'It always comes back', 'Gravity: optional'];

type Vec = Record<Key, number>;
interface Body {
  p: Vec;
  v: Vec;
  t: Vec;
  seed: number;
  tilt: number;
  /** Seconds after the intro starts when this book is released. */
  release: number;
}

const zero = (): Vec => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 1, open: 0 });

/** Accent-insensitive lower case, for search. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Home page "book orbit": twelve recipes bound as CSS 3D hardcovers that
 * orbit the headline on a rounded-rectangle ring. They tilt with the cursor,
 * can be dragged and thrown (they spring back), filter by search or category,
 * morph into a grid, and open in a focus view with the recipe's details.
 * All motion is spring physics in one requestAnimationFrame loop, which only
 * runs while the section is on screen. With reduced motion the books go
 * straight to their places.
 */
@Component({
  selector: 'app-book-orbit',
  imports: [RouterLink, DecimalPipe, Icon, Magnetic],
  templateUrl: './book-orbit.html',
  styleUrls: ['./book-orbit.css', './book-3d.css', './book-panel.css'],
})
export class BookOrbit {
  private destroyRef = inject(DestroyRef);
  private zone = inject(NgZone);

  /** All recipes (for time, rating and ingredients). */
  recipes = input<Recipe[]>([]);

  readonly categories = SHELF_CATEGORIES;
  readonly categoryCounts = SHELF_CATEGORIES.map(c => SHELF_BOOKS.filter(b => b.category === c).length);

  books = computed<OrbitBook[]>(() => {
    const byId = new Map(this.recipes().map(r => [r.recipe_id, r]));
    return SHELF_BOOKS.map(book => {
      const recipe = byId.get(book.recipeId);
      const rated = (recipe?.reviews ?? []).filter(r => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5);
      const first = recipe?.ingredients.slice(0, 4) ?? [];
      return {
        ...book,
        minutes: recipe ? formatMinutes(recipe.minutes) : null,
        ingredientCount: recipe ? recipe.ingredients.length : null,
        stepCount: recipe ? recipe.steps.length : null,
        rating: recipe ? averageRating(recipe.reviews) : null,
        reviewCount: rated.length,
        firstIngredients: first,
        note: first.length
          ? `Made with ${first.length > 1 ? first.slice(0, -1).join(', ') + ' and ' + first[first.length - 1] : first[0]}${recipe && recipe.ingredients.length > first.length ? ', among others' : ''}.`
          : null,
      };
    });
  });

  // UI state (signals: rendered by Angular; the loop only writes styles).
  mode = signal<'orbit' | 'grid'>('orbit');
  focused = signal<number | null>(null);
  coverOpen = signal(true);
  category = signal<ShelfCategory | null>(null);
  query = signal('');
  searchOpen = signal(false);
  searchIndex = signal(0);
  hovered = signal<number | null>(null);
  toast = signal<string | null>(null);
  miniIndex = signal(0);
  tooltip = signal<{ x: number; y: number } | null>(null);

  results = computed(() => {
    const q = fold(this.query().trim());
    if (!q) {
      return [];
    }
    return this.books()
      .map((book, index) => ({ book, index }))
      .filter(({ book }) => this.matches(book, q));
  });

  active = computed(() => {
    const q = fold(this.query().trim());
    const cat = this.category();
    return this.books().map(book => (!cat || book.category === cat) && (!q || this.matches(book, q)));
  });

  activeCount = computed(() => this.active().filter(Boolean).length);
  focusedBook = computed(() => {
    const i = this.focused();
    return i === null ? null : this.books()[i];
  });
  hoveredBook = computed(() => {
    const i = this.hovered();
    return i === null || this.focused() !== null ? null : this.books()[i];
  });

  private root = viewChild.required<ElementRef<HTMLElement>>('root');
  private copy = viewChild.required<ElementRef<HTMLElement>>('copy');
  private search = viewChild.required<ElementRef<HTMLInputElement>>('search');
  private bookEls = viewChildren<ElementRef<HTMLElement>>('book');
  private shadowEls = viewChildren<ElementRef<HTMLElement>>('shadow');

  // Loop state (plain fields: no change detection per frame).
  private bodies: Body[] = SHELF_BOOKS.map((_, i) => ({
    p: { ...zero(), s: 0.15, o: 0 },
    v: { ...zero(), s: 0, o: 0 },
    t: zero(),
    seed: Math.sin(i * 91.7) * 0.5 + 0.5,
    tilt: BASE_TILT[i % BASE_TILT.length],
    release: 0.25 + i * 0.07,
  }));
  private W = 1200;
  private H = 800;
  private navH = 78;
  private geo = { cx: 600, cy: 400, rx: 400, ry: 300 };
  /** Top of the screen-sized window centred in the section (focus view lives there). */
  private viewTop = 0;
  private vh = 800;
  private gridTop = 400;
  private BW = 180;
  private BH = 240;
  private phone = false;
  private reduced = false;
  private mx = 0.5;
  private my = 0.5;
  private pointerX = -9999;
  private pointerY = -9999;
  private phase = 0;
  private phaseV = 0;
  private time = 0;
  private introAt: number | null = null;
  private visible = false;
  private raf = 0;
  private last = 0;
  private ring: { x: number; y: number; len: number }[] = [];
  private ringLen = 1;
  private drag: {
    index: number | null;
    id: number;
    sx: number;
    sy: number;
    lx: number;
    ly: number;
    vx: number;
    vy: number;
    moved: boolean;
  } | null = null;
  private suppressClick = false;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private openTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      const root = this.root().nativeElement;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const phone = window.matchMedia(PHONE);
      this.reduced = reduce.matches;
      this.phone = phone.matches;
      const onReduce = (e: MediaQueryListEvent) => (this.reduced = e.matches);
      const onPhone = (e: MediaQueryListEvent) => {
        this.phone = e.matches;
        this.measure();
      };
      reduce.addEventListener('change', onReduce);
      phone.addEventListener('change', onPhone);
      this.measure();
      this.placeAtStart();

      // Measure in the next frame: measure() can change the section's height,
      // which would otherwise re-trigger the observer in the same frame.
      let measureRaf = 0;
      const resize = new ResizeObserver(() => {
        cancelAnimationFrame(measureRaf);
        measureRaf = requestAnimationFrame(() => this.measure());
      });
      resize.observe(root);
      resize.observe(this.copy().nativeElement);

      // Run the loop only while the section is on screen; start the intro the first time.
      const io = new IntersectionObserver(
        ([entry]) => {
          this.visible = entry.isIntersecting;
          if (this.visible && this.introAt === null && entry.intersectionRatio > 0.25) {
            this.introAt = this.time;
          }
          if (this.visible) {
            this.start();
          }
        },
        { threshold: [0, 0.3] },
      );
      io.observe(root);

      // Mini book in the headline: the next cover every 2.6 s.
      const mini = setInterval(() => {
        if (this.visible && !this.reduced) {
          this.miniIndex.update(i => (i + 1) % SHELF_BOOKS.length);
        }
      }, 2600);

      const onKey = (e: KeyboardEvent) => this.onKey(e);
      window.addEventListener('keydown', onKey);

      this.destroyRef.onDestroy(() => {
        reduce.removeEventListener('change', onReduce);
        phone.removeEventListener('change', onPhone);
        resize.disconnect();
        cancelAnimationFrame(measureRaf);
        io.disconnect();
        clearInterval(mini);
        clearTimeout(this.toastTimer);
        clearTimeout(this.openTimer);
        window.removeEventListener('keydown', onKey);
        cancelAnimationFrame(this.raf);
      });
    });
  }

  // ---------------------------------------------------------------- layout

  /**
   * Book size, then a ring that never touches the headline block: its radii
   * start from the measured copy box plus half a book and a margin, and the
   * section grows taller to fit it (never shorter than the screen).
   */
  private measure(): void {
    const root = this.root().nativeElement;
    const copy = this.copy().nativeElement;
    const vh = window.innerHeight;
    this.W = root.clientWidth;
    const nav = getComputedStyle(root).getPropertyValue('--bo-nav').trim();
    this.navH = parseFloat(nav) || 78;

    const bw = this.phone
      ? Math.min(this.W * 0.25, 110)
      : Math.min(Math.max(120, this.W * 0.096), 176, vh * 0.2);
    this.BW = Math.round(bw);
    this.BH = Math.round(bw * 1.327);
    root.style.setProperty('--bw', `${this.BW}px`);
    root.style.setProperty('--bh', `${this.BH}px`);
    root.style.setProperty('--bd', `${(this.BW * 0.11).toFixed(1)}px`);

    // The copy's real size (without the grid-mode scale), from its visible parts.
    const scale = copy.getBoundingClientRect().height / (copy.offsetHeight || 1) || 1;
    let left = Infinity;
    let right = -Infinity;
    copy.querySelectorAll<HTMLElement>('.bo-line > span, .bo-sub, .bo-search, .bo-cta, .bo-chip').forEach(el => {
      const r = el.getBoundingClientRect();
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    });
    const copyW = Number.isFinite(left) ? (right - left) / scale : 640;
    const copyH = copy.offsetHeight;

    // A tilted book's half extents, and the gap kept around the copy.
    const hx = this.BW / 2 + this.BH * 0.09;
    const hy = this.BH / 2 + this.BW * 0.09;
    const gap = this.phone ? 12 : 44;
    const rx = this.phone
      ? this.W / 2 + this.BW / 2 - 18                       // side books peek in from the edges
      : Math.min(this.W / 2 - hx - 16, Math.max(copyW / 2 + hx + gap, this.W * 0.3));

    // Grow ry until no point of the ring puts a book over the copy.
    const clearX = copyW / 2 + gap + hx;
    const clearY = copyH / 2 + gap + hy;
    let ry = clearY;
    for (let n = 0; n < 200; n++) {
      let hit = false;
      for (let k = 0; k < 240 && !hit; k++) {
        const t = (k / 240) * Math.PI * 2;
        const c = Math.cos(t);
        const sn = Math.sin(t);
        const x = rx * Math.sign(c) * Math.pow(Math.abs(c), 0.5);
        const y = ry * Math.sign(sn) * Math.pow(Math.abs(sn), 0.5);
        const atSide = this.phone && Math.abs(x) > rx * 0.97;
        hit = !atSide && Math.abs(x) < clearX && Math.abs(y) < clearY;
      }
      if (!hit) {
        break;
      }
      ry += 6;
    }

    // Height: navbar, ring with its books, room for the corner controls.
    const top = this.navH + 24;
    const bottom = this.phone ? 76 : 72;
    const required = Math.ceil(top + 2 * (ry + hy) + bottom);
    this.H = Math.max(vh, required);
    const cy = top + ry + hy + (this.H - required) / 2;
    this.geo = { cx: this.W / 2, cy, rx, ry };
    this.vh = vh;
    this.viewTop = Math.max(0, (this.H - vh) / 2);
    // Grid view: everything fits in the screen-sized window in the middle of the section.
    this.gridTop = this.viewTop + top + copyH * 0.62 + 16;

    if (Math.abs(root.offsetHeight - this.H) > 1) {
      root.style.height = `${this.H}px`;
    }
    root.style.setProperty('--copy-y', `${cy.toFixed(1)}px`);
    root.style.setProperty('--grid-dy', `${(this.viewTop + top + (copyH * 0.62) / 2 - cy).toFixed(1)}px`);
    root.style.setProperty('--view-top', `${this.viewTop.toFixed(1)}px`);
    this.buildRing();
  }

  private ringCenter(): { cx: number; cy: number; rx: number; ry: number } {
    return this.geo;
  }

  /** Superellipse (exponent .5: a rounded rectangle), sampled and indexed by arc length. */
  private buildRing(): void {
    const { cx, cy, rx, ry } = this.ringCenter();
    const N = 720;
    const pts: { x: number; y: number; len: number }[] = [];
    let len = 0;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2 - Math.PI / 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const x = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 0.5);
      const y = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 0.5);
      if (i > 0) {
        len += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
      }
      pts.push({ x, y, len });
    }
    this.ring = pts;
    this.ringLen = len;
  }

  /** Point at fraction u (0-1) of the ring's length. */
  private ringPoint(u: number): { x: number; y: number } {
    const target = (((u % 1) + 1) % 1) * this.ringLen;
    let lo = 0;
    let hi = this.ring.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].len < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    const b = this.ring[lo];
    const a = this.ring[Math.max(0, lo - 1)];
    const span = b.len - a.len || 1;
    const f = (target - a.len) / span;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  /** Before the intro: every book sits small and invisible at the headline. */
  private placeAtStart(): void {
    const { cx, cy } = this.ringCenter();
    for (const b of this.bodies) {
      Object.assign(b.p, { x: cx, y: cy, z: 0, s: 0.15, o: 0 });
    }
    if (this.reduced) {
      this.introAt = -10;
    }
  }

  // ------------------------------------------------------------------ loop

  private start(): void {
    if (this.raf) {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.last = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(MAX_DT, (now - this.last) / 1000);
        this.last = now;
        this.step(dt);
        this.render();
        this.raf = this.visible ? requestAnimationFrame(frame) : 0;
      };
      this.raf = requestAnimationFrame(frame);
    });
  }

  private step(dt: number): void {
    this.time += dt;
    if (!this.reduced && this.mode() === 'orbit' && this.focused() === null) {
      this.phase += (DRIFT + this.phaseV * 60) * dt;
    }
    this.phaseV *= PHASE_DECAY;

    this.targets();

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (this.drag?.index === i && this.drag.moved) {
        continue; // follows the pointer exactly (set in onPointerMove)
      }
      if (this.reduced) {
        Object.assign(b.p, b.t);
        continue;
      }
      const h = dt / SUBSTEPS;
      for (let n = 0; n < SUBSTEPS; n++) {
        for (const k of KEYS) {
          const a = STIFF[k] * (b.t[k] - b.p[k]) - DAMP[k] * b.v[k];
          b.v[k] += a * h;
          b.p[k] += b.v[k] * h;
        }
      }
    }
  }

  /** Where every book wants to be this frame. */
  private targets(): void {
    const { cx, cy } = this.ringCenter();
    const active = this.active();
    const focused = this.focused();
    const hovered = this.hovered();
    const grid = this.mode() === 'grid';
    const activeIdx = active.map((a, i) => (a ? i : -1)).filter(i => i >= 0);
    const n = activeIdx.length || 1;
    const px = this.mx - 0.5;
    const py = this.my - 0.5;

    // Grid geometry.
    const cols = this.phone ? 3 : 6;
    const rows = Math.ceil(n / cols);
    const areaTop = this.gridTop;
    const areaH = this.viewTop + this.vh - areaTop - (this.phone ? 72 : 56);
    const gs = Math.min(
      0.78,
      (areaH / rows - 16) / this.BH,
      ((this.W * 0.92) / cols - 16) / this.BW,
    );
    const cellW = this.BW * gs + 20;
    const cellH = this.BH * gs + 20;
    const gridCy = areaTop + areaH / 2;

    // Focus geometry.
    const fs = this.phone ? Math.min(1.8, (this.H * 0.34) / this.BH) : Math.min(1.6, (this.H * 0.56) / this.BH);
    // Phones: centre the open spread (cover + pages ≈ 1.93 book widths) on screen.
    const fx = this.phone
      ? this.W / 2 + this.BW * fs * 0.46
      : Math.max(this.BW * fs * 1.5 + 30, this.W * 0.53 - (this.BW * fs) / 2 - 24);
    const fy = this.phone
      ? this.viewTop + this.navH + 24 + (this.BH * fs) / 2
      : this.viewTop + this.navH + (this.H - 2 * this.viewTop - this.navH) * 0.5;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const t = b.t;
      const depth = 0.6 + b.seed * 0.8;
      const released = this.introAt !== null && this.time - this.introAt >= b.release;

      if (!released) {
        Object.assign(t, { x: cx, y: cy, z: 0, rx: 0, ry: 0, rz: b.tilt, s: 0.15, o: 0, open: 0 });
        continue;
      }

      if (!active[i]) {
        // Falls below the screen, spinning, and fades.
        Object.assign(t, { x: b.p.x, y: this.H + this.BH * 1.2, z: 0, rx: 20, ry: 0, rz: b.tilt + 60, s: 0.9, o: 0, open: 0 });
        continue;
      }

      if (focused !== null) {
        if (i === focused) {
          Object.assign(t, {
            x: fx + px * -10, y: fy + py * -8, z: 120,
            rx: py * -6, ry: -12 + px * 8, rz: 0,
            s: fs, o: 1, open: this.coverOpen() ? 0.92 : 0.04,
          });
        } else {
          // Flies outward along its angle from the centre.
          const ang = Math.atan2(b.p.y - this.H / 2, b.p.x - this.W / 2);
          Object.assign(t, {
            x: this.W / 2 + Math.cos(ang) * this.W * 0.62,
            y: this.H / 2 + Math.sin(ang) * this.H * 0.62,
            z: -80, rx: 0, ry: 0, rz: b.tilt, s: 0.7, o: 0, open: 0,
          });
        }
        continue;
      }

      const k = activeIdx.indexOf(i);
      let x: number;
      let y: number;
      let s: number;
      let z = 0;
      let rz = b.tilt;

      if (grid) {
        const row = Math.floor(k / cols);
        const inRow = Math.min(cols, n - row * cols);
        const col = k % cols;
        x = this.W / 2 + (col - (inRow - 1) / 2) * cellW + px * -10 * depth;
        y = gridCy + (row - (rows - 1) / 2) * cellH + py * -8 * depth;
        s = gs;
        rz = b.tilt * 0.25;
      } else {
        const pt = this.ringPoint(this.phase / (Math.PI * 2) + k / n);
        x = pt.x;
        y = pt.y;
        s = 1;
        x += px * -38 * depth;
        y += py * -26 * depth;
        if (!this.reduced) {
          y += Math.sin(this.time * 0.7 + i * 1.7) * 5;
          rz += Math.sin(this.time * 0.5 + i) * 2;
        }
      }

      // Cursor repel.
      const dx = x - this.pointerX;
      const dy = y - this.pointerY;
      const dist = Math.hypot(dx, dy);
      const reach = this.BW * 1.25;
      if (hovered !== i && dist < reach && dist > 0.1 && !this.drag) {
        const push = (1 - dist / reach) * this.BW * 0.35;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      }

      let open = 0;
      if (hovered === i) {
        z = 70;
        s *= 1.07;
        rz *= 0.45;
        open = 0.06;
      }
      if (this.drag?.index === i) {
        z = 110;
        s *= 1.1;
      }
      // Books turn slightly towards the centre, so their spine or page edges show.
      const face = grid ? 0 : Math.max(-1, Math.min(1, (x - cx) / this.geo.rx)) * -26;
      Object.assign(t, { x, y, z, rx: 6 + py * -16, ry: face + px * 22, rz, s, o: 1, open });
    }
  }

  private render(): void {
    const els = this.bookEls();
    const shadows = this.shadowEls();
    for (let i = 0; i < this.bodies.length; i++) {
      const el = els[i]?.nativeElement;
      const sh = shadows[i]?.nativeElement;
      if (!el) {
        continue;
      }
      const p = this.bodies[i].p;
      el.style.transform =
        `translate3d(${(p.x - this.BW / 2).toFixed(1)}px, ${(p.y - this.BH / 2).toFixed(1)}px, ${p.z.toFixed(1)}px) ` +
        `rotateZ(${p.rz.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${Math.max(0.01, p.s).toFixed(3)})`;
      el.style.opacity = Math.min(1, Math.max(0, p.o)).toFixed(3);
      el.style.zIndex = String(Math.round(1000 + p.z * 4 + i * 0.01));
      el.style.setProperty('--open', Math.min(1, Math.max(0, p.open)).toFixed(3));
      el.style.setProperty('--gx', (p.ry * 2).toFixed(1));
      el.style.visibility = p.o < 0.01 ? 'hidden' : 'visible';
      if (sh) {
        const lift = Math.max(0, p.z);
        const w = this.BW * p.s;
        sh.style.transform =
          `translate3d(${(p.x - w / 2 + lift * 0.15).toFixed(1)}px, ${(p.y + (this.BH * p.s) / 2 - 10 + lift * 0.35).toFixed(1)}px, 0) ` +
          `scale(${(w / this.BW).toFixed(3)}, 1)`;
        sh.style.opacity = (Math.min(1, Math.max(0, p.o)) * Math.max(0.15, 1 - lift / 160)).toFixed(3);
      }
    }
  }

  // ---------------------------------------------------------- interaction

  onPointerMove(e: PointerEvent): void {
    const rect = this.root().nativeElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointerX = x;
    this.pointerY = y;
    if (e.pointerType === 'mouse') {
      this.mx = x / this.W;
      this.my = y / this.H;
    }
    if (this.hovered() !== null && !this.drag) {
      this.tooltip.set({ x, y });
    }

    const d = this.drag;
    if (!d || d.id !== e.pointerId) {
      return;
    }
    const dx = e.clientX - d.lx;
    const dy = e.clientY - d.ly;
    d.vx = d.vx * 0.5 + dx * 0.5;
    d.vy = d.vy * 0.5 + dy * 0.5;
    d.lx = e.clientX;
    d.ly = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) >= CLICK_SLOP) {
      d.moved = true;
      this.tooltip.set(null);
    }
    if (!d.moved) {
      return;
    }
    if (d.index === null) {
      // Dragging empty space spins the ring.
      this.phaseV += dx * 0.00009 * 4;
      return;
    }
    const b = this.bodies[d.index];
    Object.assign(b.p, {
      x, y, z: 110, s: 1.1, o: 1, open: 0,
      rz: b.tilt + d.vx * 2.2, ry: d.vx * 3, rx: -d.vy * 3,
    });
    b.v = { ...zero(), s: 0, o: 0 };
    this.start();
  }

  onBookPointerDown(e: PointerEvent, index: number): void {
    if (this.focused() !== null) {
      // The open book itself doesn't close the view (clicking it toggles the cover).
      if (this.focused() === index) {
        e.stopPropagation();
      }
      return;
    }
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.drag = { index, id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, vx: 0, vy: 0, moved: false };
  }

  onStagePointerDown(e: PointerEvent): void {
    if (this.focused() !== null) {
      this.close();
      return;
    }
    // Spin by dragging empty space with a mouse or pen (touch scrolls the page).
    if (e.pointerType === 'touch' || e.button !== 0 || this.mode() !== 'orbit') {
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.drag = { index: null, id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, vx: 0, vy: 0, moved: false };
  }

  onPointerUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) {
      return;
    }
    this.drag = null;
    if (d.index !== null && d.moved) {
      // Thrown: keep the pointer's velocity and let the spring bring it home.
      const b = this.bodies[d.index];
      b.v.x = d.vx * 60;
      b.v.y = d.vy * 60;
      b.v.rz = d.vx * 20;
      this.suppressClick = true;
      this.zone.run(() => this.showToast(THROW_TOASTS[Math.floor(Math.random() * THROW_TOASTS.length)]));
    }
  }

  onBookClick(index: number): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    if (this.focused() === index) {
      this.toggleCover();
      return;
    }
    this.open(index);
  }

  onPointerLeave(): void {
    this.mx = 0.5;
    this.my = 0.5;
    this.pointerX = -9999;
    this.pointerY = -9999;
    this.hovered.set(null);
    this.tooltip.set(null);
  }

  hover(index: number | null, e?: PointerEvent): void {
    if (this.drag?.moved) {
      return;
    }
    this.hovered.set(index);
    if (index !== null && e && e.pointerType === 'mouse') {
      const rect = this.root().nativeElement.getBoundingClientRect();
      this.tooltip.set({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else {
      this.tooltip.set(null);
    }
  }

  // ----------------------------------------------------------- focus view

  open(index: number): void {
    if (!this.active()[index]) {
      return;
    }
    this.hovered.set(null);
    this.tooltip.set(null);
    this.searchOpen.set(false);
    this.coverOpen.set(false);
    this.focused.set(index);
    this.centreOnScreen();
    clearTimeout(this.openTimer);
    this.openTimer = setTimeout(() => this.coverOpen.set(true), this.reduced ? 0 : 650);
    this.start();
  }

  /** Scroll so the section's screen-sized middle window fills the screen (focus and grid live there). */
  private centreOnScreen(): void {
    const rect = this.root().nativeElement.getBoundingClientRect();
    if (Math.abs(rect.top + this.viewTop) > 4) {
      window.scrollTo({ top: window.scrollY + rect.top + this.viewTop, behavior: this.reduced ? 'auto' : 'smooth' });
    }
  }

  close(): void {
    const i = this.focused();
    clearTimeout(this.openTimer);
    this.coverOpen.set(false);
    this.focused.set(null);
    this.start();
    // Give keyboard focus back to the book that was open.
    if (i !== null) {
      setTimeout(() => this.bookEls()[i]?.nativeElement.focus({ preventScroll: true }));
    }
  }

  go(dir: 1 | -1): void {
    const i = this.focused();
    if (i === null) {
      return;
    }
    const active = this.active();
    const n = active.length;
    for (let k = 1; k <= n; k++) {
      const j = (i + dir * k + n) % n;
      if (active[j]) {
        this.open(j);
        return;
      }
    }
  }

  toggleCover(): void {
    this.coverOpen.update(v => !v);
    this.start();
  }

  // ---------------------------------------------------- grid, filter, search

  toggleMode(): void {
    this.setMode(this.mode() === 'orbit' ? 'grid' : 'orbit');
  }

  setMode(mode: 'orbit' | 'grid'): void {
    if (this.mode() === mode) {
      return;
    }
    this.mode.set(mode);
    if (mode === 'grid') {
      this.centreOnScreen();
    }
    this.kick();
  }

  setCategory(cat: ShelfCategory): void {
    this.category.update(c => (c === cat ? null : cat));
    this.kick(0.5);
  }

  onQuery(value: string): void {
    this.query.set(value);
    this.searchIndex.set(0);
    this.searchOpen.set(value.trim().length > 0);
    this.start();
  }

  onSearchKey(e: KeyboardEvent): void {
    const results = this.results();
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      this.searchOpen.set(true);
      this.searchIndex.update(i => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      this.searchIndex.update(i => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = results[this.searchIndex()];
      if (hit) {
        this.open(hit.index);
      }
    } else if (e.key === 'Escape') {
      this.searchOpen.set(false);
    }
  }

  clearSearch(): void {
    this.onQuery('');
  }

  /** Split a title around the search match, for highlighting. */
  highlight(title: string): [string, string, string] {
    const q = fold(this.query().trim());
    const i = q ? fold(title).indexOf(q) : -1;
    return i < 0 ? [title, '', ''] : [title.slice(0, i), title.slice(i, i + q.length), title.slice(i + q.length)];
  }

  /** Mini book click: shuffle the ring's tilts and give every book a nudge. */
  shuffle(): void {
    for (const b of this.bodies) {
      b.tilt = (Math.random() * 2 - 1) * 18;
    }
    this.phase += Math.PI * (0.3 + Math.random() * 0.4);
    this.kick(1.2);
    this.showToast('Shelf shuffled');
  }

  private kick(power = 1): void {
    if (this.reduced) {
      return;
    }
    for (const b of this.bodies) {
      b.v.rz += (Math.random() * 2 - 1) * 260 * power;
      b.v.z += (80 + Math.random() * 160) * power;
    }
    this.start();
  }

  private matches(book: OrbitBook, q: string): boolean {
    return (
      fold(book.title).includes(q) ||
      fold(book.category).includes(q) ||
      book.firstIngredients.some(ing => fold(ing).includes(q))
    );
  }

  private showToast(text: string): void {
    this.toast.set(text);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 1800);
  }

  private onKey(e: KeyboardEvent): void {
    const typing = (e.target as HTMLElement | null)?.closest('input, textarea, [contenteditable="true"]');
    if (this.focused() !== null) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.zone.run(() => this.close());
      } else if (e.key === 'ArrowRight' && !typing) {
        e.preventDefault();
        this.zone.run(() => this.go(1));
      } else if (e.key === 'ArrowLeft' && !typing) {
        e.preventDefault();
        this.zone.run(() => this.go(-1));
      }
      return;
    }
    // "/" focuses the shelf search while the section is on screen.
    if (e.key === '/' && !typing && this.visible) {
      e.preventDefault();
      this.search().nativeElement.focus({ preventScroll: true });
    }
  }
}
