// Text helpers for the cookbook pages. Pure functions, no DOM.
import { Recipe, averageRating } from '../../models/recipe';
import { meaningfulTags, tagLabel } from '../../config/hidden-tags';
import { decodeEntities } from '../../pipes/decode-entities.pipe';
import { formatMinutes, titleCase } from '../../utils/text';

const MAX_INGREDIENTS = 14;
const TWO_COLUMNS_FROM = 9;      // more than 8 ingredients -> two columns
const MAX_STEPS = 5;
const QUOTE_MAX = 120;

export const pad2 = (n: number) => String(n).padStart(2, '0');

/** "N° 05 · Main dish · 50 min" */
export function metaLine(recipe: Recipe, number: number): string {
  const tag = meaningfulTags(recipe.tags)[0];
  const label = tag ? tagLabel(tag) : null;
  return [`N° ${pad2(number)}`, label ? label.charAt(0).toUpperCase() + label.slice(1) : null, formatMinutes(recipe.minutes)]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Long names get their last 1–2 words on a second line,
 * like "Spaghetti / al pomodoro".
 */
export function splitTitle(name: string): { main: string; tail: string | null } {
  const words = titleCase(name).split(/\s+/);
  if (words.length < 3) {
    return { main: words.join(' '), tail: null };
  }
  const tailWords = words.length >= 6 ? 2 : 1;
  return { main: words.slice(0, -tailWords).join(' '), tail: words.slice(-tailWords).join(' ') };
}

/** "★ 4.8 · 23 reviews" or "Not rated yet" */
export function ratingLine(recipe: Recipe): string {
  const avg = averageRating(recipe.reviews);
  const count = recipe.reviews.length;
  return avg === null ? 'Not rated yet' : `★ ${avg.toFixed(1)} · ${count} ${count === 1 ? 'review' : 'reviews'}`;
}

export function ingredientList(recipe: Recipe): { shown: string[]; more: number; twoColumns: boolean } {
  const all = recipe.ingredients;
  return {
    shown: all.slice(0, MAX_INGREDIENTS),
    more: Math.max(0, all.length - MAX_INGREDIENTS),
    twoColumns: all.length >= TWO_COLUMNS_FROM,
  };
}

export function methodSteps(recipe: Recipe, max = MAX_STEPS): { shown: string[]; more: number } {
  const steps = recipe.steps.map(s => {
    const text = decodeEntities(s).trim();
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  return { shown: steps.slice(0, max), more: Math.max(0, steps.length - max) };
}

/** A short quote from the first review, cut at a word boundary. */
export function reviewQuote(recipe: Recipe): { text: string; by: string } | null {
  const review = recipe.reviews.find(r => (r.comment ?? '').trim());
  if (!review) {
    return null;
  }
  let text = decodeEntities(review.comment).replace(/\s+/g, ' ').trim();
  if (text.length > QUOTE_MAX) {
    const cut = text.slice(0, QUOTE_MAX);
    text = cut.slice(0, Math.max(cut.lastIndexOf(' '), QUOTE_MAX - 20)).replace(/[\s,.;:!-]+$/, '') + '…';
  }
  const by = review.source === 'application' && review.username
    ? `${review.username} on Recipe Finder`
    : 'a cook on food.com';
  return { text, by };
}
