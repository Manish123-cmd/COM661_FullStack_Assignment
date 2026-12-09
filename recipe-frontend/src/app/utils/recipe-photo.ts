import { RECIPE_PHOTO_IDS } from '../config/recipe-images.generated';

/** True when public/images/recipes/<id>.webp exists (from the generated manifest). */
export function hasPhoto(recipeId: number): boolean {
  return RECIPE_PHOTO_IDS.has(recipeId);
}

/** The photo's URL, or null when the recipe has none (so nothing 404s). */
export function photoUrl(recipeId: number): string | null {
  return hasPhoto(recipeId) ? `images/recipes/${recipeId}.webp` : null;
}
