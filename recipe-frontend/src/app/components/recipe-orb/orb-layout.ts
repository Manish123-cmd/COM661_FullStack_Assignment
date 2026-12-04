// Tile layout for the recipe globe: positions on a Fibonacci sphere, which
// tiles show a photo, and which photo goes where. Pure functions, no DOM.
import { FeaturedRecipe } from '../../config/featured-recipes';
import { Recipe } from '../../models/recipe';
import { formatMinutes, titleCase } from '../../utils/text';

const GOLDEN_ANGLE = 2.39996;       // radians
const PHOTO_REPEATS = 3;            // each featured photo appears this many times
const ASSIGN_TRIES = 200;           // seeded shuffles when spreading the photos

export interface OrbTile {
  kind: 'photo' | 'text';
  id: number;
  title: string;
  time: string | null;
  image: string | null;
  /** Fixed CSS transform that puts the tile on the sphere (uses --orb-r). */
  transform: string;
  /** Unit position on the sphere, for the per-frame "which way is it facing" shading. */
  theta: number;    // radians around the vertical axis
  sinLat: number;
  cosLat: number;
}

interface Point {
  theta: number;
  lat: number;
  v: [number, number, number];
}

function fibonacciPoints(n: number): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const phi = i * GOLDEN_ANGLE;
    const x = Math.cos(phi) * r;
    const z = Math.sin(phi) * r;
    return { theta: Math.atan2(x, z), lat: Math.asin(y), v: [x, y, z] };
  });
}

const angle = (a: Point, b: Point) =>
  Math.acos(Math.max(-1, Math.min(1, a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2])));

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

/**
 * Decide which photo goes in each photo slot so that copies of the same photo
 * are as far apart as possible: greedy placement, repeated over seeded
 * shuffles of the slot order, keeping the result whose closest pair of
 * repeats is furthest apart.
 */
function assignPhotos(slots: Point[], photoCount: number): number[] {
  const rand = seededRandom(0x0b5e55ed);
  let best: number[] = [];
  let bestScore = -1;
  for (let attempt = 0; attempt < ASSIGN_TRIES; attempt++) {
    const order = slots.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const left = Array(photoCount).fill(PHOTO_REPEATS);
    const pick = Array(slots.length).fill(-1);
    for (const s of order) {
      let bestPhoto = -1;
      let bestDist = -1;
      for (let p = 0; p < photoCount; p++) {
        if (left[p] === 0) continue;
        // Distance to the nearest slot already holding this photo.
        let d = Math.PI;
        pick.forEach((q, t) => { if (q === p) d = Math.min(d, angle(slots[s], slots[t])); });
        if (d > bestDist) { bestDist = d; bestPhoto = p; }
      }
      pick[s] = bestPhoto;
      left[bestPhoto]--;
    }
    // Score: the closest pair of identical photos.
    let score = Math.PI;
    for (let a = 0; a < slots.length; a++) {
      for (let b = a + 1; b < slots.length; b++) {
        if (pick[a] === pick[b]) score = Math.min(score, angle(slots[a], slots[b]));
      }
    }
    if (score > bestScore) { bestScore = score; best = pick; }
  }
  return best;
}

/**
 * Build `count` tiles: every featured photo PHOTO_REPEATS times, spread evenly
 * among the text tiles, and text tiles for other recipes from the API.
 */
export function buildGlobe(recipes: Recipe[], featured: FeaturedRecipe[], count: number): OrbTile[] {
  const byId = new Map(recipes.map(r => [r.recipe_id, r]));
  const featuredIds = new Set(featured.map(f => f.recipeId));
  const others = recipes.filter(r => !featuredIds.has(r.recipe_id));

  const photoCount = Math.min(featured.length * PHOTO_REPEATS, count);
  const textCount = Math.min(others.length, count - photoCount);
  const total = photoCount + textCount;
  if (total === 0) {
    return [];
  }
  const points = fibonacciPoints(total);

  // Photo slots spaced evenly through the spiral order, so photos and text
  // tiles are mixed over the whole sphere.
  const photoSlots = new Set(
    Array.from({ length: photoCount }, (_, k) => Math.min(total - 1, Math.floor(((k + 0.5) * total) / photoCount))),
  );
  const slotIndexes = [...photoSlots];
  const assignment = assignPhotos(slotIndexes.map(i => points[i]), featured.length);
  const photoAt = new Map(slotIndexes.map((pointIndex, k) => [pointIndex, featured[assignment[k]]]));

  let textIndex = 0;
  return points.map((pt, i) => {
    const transform =
      `rotateY(${((pt.theta * 180) / Math.PI).toFixed(2)}deg) ` +
      `rotateX(${((pt.lat * 180) / Math.PI).toFixed(2)}deg) translateZ(calc(var(--orb-r) + var(--orb-lift, 0px)))`;
    const geometry = { transform, theta: pt.theta, sinLat: Math.sin(pt.lat), cosLat: Math.cos(pt.lat) };
    const photo = photoAt.get(i);
    if (photo) {
      const recipe = byId.get(photo.recipeId);
      return {
        kind: 'photo' as const, id: photo.recipeId, title: photo.name,
        time: recipe ? formatMinutes(recipe.minutes) : null, image: photo.image, ...geometry,
      };
    }
    // Text tiles: other recipes, spread evenly through the whole list.
    const recipe = others[Math.floor((textIndex++ * others.length) / textCount)];
    return {
      kind: 'text' as const, id: recipe.recipe_id, title: titleCase(recipe.name),
      time: formatMinutes(recipe.minutes), image: null, ...geometry,
    };
  });
}
