/**
 * Broken-glass geometry for the Top rated carousel: a radial crack pattern
 * (rays from an impact point, crossed by two jagged rings) cut out of the
 * card's chamfered outline. All in px of the card box.
 */
export interface Point {
  x: number;
  y: number;
}

export interface Shard {
  points: Point[];
  centre: Point;
  /** Flight: direction (unit), distance, fall, spin. */
  dir: Point;
  dist: number;
  fall: number;
  spin: number;
  tilt: number;
}

export interface Crack {
  impact: Point;
  shards: Shard[];
  /** SVG path of every crack line, for the moment before the pieces fly. */
  lines: string;
}

const RAYS = 11;

/** Small seeded random generator, so a card always breaks the same way. */
function rng(seed: number): () => number {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The card outline: a rectangle with the top-left and bottom-right corners cut. */
export function cardOutline(w: number, h: number, cut: number): Point[] {
  return [
    { x: cut, y: 0 }, { x: w, y: 0 }, { x: w, y: h - cut },
    { x: w - cut, y: h }, { x: 0, y: h }, { x: 0, y: cut },
  ];
}

export function chamferPath(w: number, h: number, cut: number): string {
  return `polygon(${cardOutline(w, h, cut).map(p => `${p.x}px ${p.y}px`).join(', ')})`;
}

/** Where a ray from o at angle a leaves the outline. */
function hit(o: Point, a: number, outline: Point[]): Point {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % outline.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) {
      continue;
    }
    const t = ((p.x - o.x) * ey - (p.y - o.y) * ex) / den;
    const s = ((p.x - o.x) * dy - (p.y - o.y) * dx) / den;
    if (t > 0 && s >= 0 && s <= 1 && t < best) {
      best = t;
    }
  }
  return { x: o.x + dx * best, y: o.y + dy * best };
}

const lerp = (a: Point, b: Point, f: number): Point => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });

export function crackPattern(w: number, h: number, cut: number, seed: number): Crack {
  const r = rng(seed);
  const outline = cardOutline(w, h, cut);
  const impact = { x: w * (0.4 + r() * 0.2), y: h * (0.38 + r() * 0.24) };
  const angleOf = (p: Point) => {
    const a = Math.atan2(p.y - impact.y, p.x - impact.x);
    return a < 0 ? a + Math.PI * 2 : a;
  };

  const step = (Math.PI * 2) / RAYS;
  const start = r() * step;
  const angles = Array.from({ length: RAYS }, (_, k) => start + k * step + (r() - 0.5) * step * 0.5);
  const edge = angles.map(a => hit(impact, a, outline));
  const ring1 = edge.map(b => lerp(impact, b, 0.24 + r() * 0.12));
  const ring2 = edge.map(b => lerp(impact, b, 0.56 + r() * 0.14));
  const corners = outline.map(p => ({ p, a: angleOf(p) }));

  const shards: Shard[] = [];
  const add = (points: Point[]) => {
    const centre = points.reduce((c, p) => ({ x: c.x + p.x / points.length, y: c.y + p.y / points.length }), { x: 0, y: 0 });
    const vx = centre.x - impact.x;
    const vy = centre.y - impact.y;
    const len = Math.hypot(vx, vy) || 1;
    shards.push({
      points,
      centre,
      dir: { x: vx / len, y: vy / len },
      dist: w * (0.18 + r() * 0.3) * (0.7 + len / w),
      fall: h * (0.45 + r() * 0.6),
      spin: (r() - 0.5) * 200,
      tilt: (r() - 0.5) * 120,
    });
  };

  for (let k = 0; k < RAYS; k++) {
    const n = (k + 1) % RAYS;
    add([impact, ring1[k], ring1[n]]);
    add([ring1[k], ring2[k], ring2[n], ring1[n]]);
    // Outer piece follows the outline, corners included.
    const a0 = angles[k];
    let a1 = angles[n];
    if (a1 <= a0) {
      a1 += Math.PI * 2;
    }
    const between = corners
      .map(c => ({ p: c.p, a: c.a < a0 ? c.a + Math.PI * 2 : c.a }))
      .filter(c => c.a > a0 && c.a < a1)
      .sort((x, y) => x.a - y.a)
      .map(c => c.p);
    add([ring2[k], edge[k], ...between, edge[n], ring2[n]]);
  }

  const f = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const rays = edge.map((b, k) => `M${f(impact)} L${f(ring1[k])} L${f(ring2[k])} L${f(b)}`).join(' ');
  const rings = [ring1, ring2].map(ring => `M${ring.map(f).join(' L')} Z`).join(' ');
  return { impact, shards, lines: `${rays} ${rings}` };
}
