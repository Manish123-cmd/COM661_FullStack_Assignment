// Seeded "photos tossed on a table" layout for the home page hero.
// Pure functions: same inputs (area, count, size limits) -> same layout on
// every visit, so nothing jumps on reload.

/** The free space for the cards, in px relative to the hero's sticky viewport. */
export interface CardArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where one card goes: its centre (px, same coordinates as the area) and its tilt. */
export interface CardPlacement {
  x: number;
  y: number;
  rot: number;
}

export interface ScatterResult {
  cardWidth: number;
  placements: CardPlacement[];
  /** false if some cards had to use the jittered-grid fallback. */
  allRandom: boolean;
}

const SEED = 0x5eed2026;
const ASPECT = 3 / 2;          // photos are 3:2
const MAX_ROT = 9;             // degrees, either way
const MAX_COVERED = 0.2;       // no card may be covered more than 20% by later cards
const ATTEMPTS = 300;          // random tries per card
const SAFETY = 6;              // px kept clear around each card (hover lift, shadows)
const TARGET_FILL = 0.42;      // share of the area the cards should cover

/** Small fast seeded random generator (mulberry32). */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const boxArea = (b: Box) => (b.right - b.left) * (b.bottom - b.top);

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Half width/height of the box a w×h card occupies when rotated by `rot` degrees. */
function halfExtent(w: number, rot: number): [number, number] {
  const h = w / ASPECT;
  const r = (Math.abs(rot) * Math.PI) / 180;
  return [(w * Math.cos(r) + h * Math.sin(r)) / 2 + SAFETY, (w * Math.sin(r) + h * Math.cos(r)) / 2 + SAFETY];
}

/**
 * Lay out `count` cards inside `area`. Card width starts from a size that fills
 * `fill` of the area (42% by default; clamped to [minWidth, maxWidth]) and
 * shrinks step by step until every card can be placed randomly under the
 * overlap rule.
 */
export function scatterCards(
  area: CardArea, count: number, minWidth: number, maxWidth: number, fill = TARGET_FILL,
): ScatterResult {
  const W = Math.max(0, area.right - area.left);
  const H = Math.max(0, area.bottom - area.top);
  if (count === 0 || W === 0 || H === 0) {
    return { cardWidth: minWidth, placements: [], allRandom: true };
  }

  let width = Math.sqrt((fill * W * H * ASPECT) / count);
  width = Math.max(minWidth, Math.min(maxWidth, width));
  // A rotated card must always fit in the area at all.
  const fits = (w: number) => {
    const [hx, hy] = halfExtent(w, MAX_ROT);
    return 2 * hx <= W && 2 * hy <= H;
  };
  while (width > 60 && !fits(width)) {
    width *= 0.95;
  }

  let last: ScatterResult | null = null;
  for (let step = 0; step < 14; step++) {
    last = tryScatter(area, count, width);
    if (last.allRandom) {
      return last;
    }
    width = Math.max(60, width * 0.93);   // too crowded: smaller cards, try again
  }
  return last!;
}

function tryScatter(area: CardArea, count: number, width: number): ScatterResult {
  const rand = seededRandom(SEED);
  const W = area.right - area.left;
  const rots = Array.from({ length: count }, () => (rand() * 2 - 1) * MAX_ROT);
  const placed: { box: Box; covered: number }[] = [];
  const placements: CardPlacement[] = [];
  let allRandom = true;

  for (let i = 0; i < count; i++) {
    const rot = rots[i];
    const [hx, hy] = halfExtent(width, rot);
    // Spread across the width: early tries stay in this card's third (left / middle / right).
    const band = i % 3;
    let chosen: { box: Box; x: number; y: number } | null = null;

    for (let attempt = 0; attempt < ATTEMPTS && !chosen; attempt++) {
      const inBand = attempt < ATTEMPTS / 2;
      const minX = area.left + hx;
      const maxX = area.right - hx;
      const lo = inBand ? Math.max(minX, area.left + (band * W) / 3) : minX;
      const hi = inBand ? Math.min(maxX, area.left + ((band + 1) * W) / 3) : maxX;
      if (hi < lo || area.bottom - hy < area.top + hy) {
        continue;
      }
      const x = lo + rand() * (hi - lo);
      const y = area.top + hy + rand() * (area.bottom - area.top - 2 * hy);
      const box = { left: x - hx, top: y - hy, right: x + hx, bottom: y + hy };
      // The new card lies on top: check how much it would cover each earlier card.
      const ok = placed.every(p => p.covered + overlap(box, p.box) / boxArea(p.box) <= MAX_COVERED);
      if (ok) {
        chosen = { box, x, y };
      }
    }

    if (chosen) {
      placed.forEach(p => (p.covered += overlap(chosen!.box, p.box) / boxArea(p.box)));
      placed.push({ box: chosen.box, covered: 0 });
      placements.push({ x: chosen.x, y: chosen.y, rot });
    } else {
      // Fallback: the remaining cards go on a loosely jittered grid.
      allRandom = false;
      placements.push(...jitteredGrid(area, count - i, width, rots.slice(i), rand));
      break;
    }
  }
  return { cardWidth: Math.round(width), placements, allRandom };
}

function jitteredGrid(area: CardArea, n: number, width: number, rots: number[], rand: () => number): CardPlacement[] {
  const W = area.right - area.left;
  const H = area.bottom - area.top;
  const cols = Math.max(1, Math.round(Math.sqrt((n * W) / H)));
  const rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, k) => {
    const [hx, hy] = halfExtent(width, rots[k]);
    const cx = area.left + ((k % cols) + 0.5) * (W / cols) + (rand() - 0.5) * 0.2 * (W / cols);
    const cy = area.top + (Math.floor(k / cols) + 0.5) * (H / rows) + (rand() - 0.5) * 0.2 * (H / rows);
    return {
      x: Math.min(area.right - hx, Math.max(area.left + hx, cx)),
      y: Math.min(area.bottom - hy, Math.max(area.top + hy, cy)),
      rot: rots[k],
    };
  });
}
