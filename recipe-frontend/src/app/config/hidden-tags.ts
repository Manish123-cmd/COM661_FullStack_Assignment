// Food.com tags that describe the dataset's structure rather than the recipe
// ("course", "preparation", ...). They are on almost every recipe, so they are
// hidden in the UI. Edit this list to show or hide more tags.
//
// Only the display is filtered: the data, the tag filter on the recipe list,
// and the admin edit form all still use every tag.
export const HIDDEN_TAGS: ReadonlySet<string> = new Set([
  // Category headings
  'course',
  'cuisine',
  'dietary',
  'equipment',
  'main-ingredient',
  'occasion',
  'preparation',
  'taste-mood',
  'technique',
  'time-to-make',
  'number-of-servings',
  'free-of-something',
  'low-in-something',
  'high-in-something',
  'presentation',
  'healthy-2',

  // Counts and time buckets (the time is already shown as a badge)
  '3-steps-or-less',
  '5-ingredients-or-less',
  '15-minutes-or-less',
  '30-minutes-or-less',
  '60-minutes-or-less',
  '4-hours-or-less',
  '1-day-or-more',
]);

// Tags worth showing, in their original order.
export function meaningfulTags(tags: readonly string[] = []): string[] {
  return tags.filter(tag => !HIDDEN_TAGS.has(tag.toLowerCase()));
}

// "north-american" -> "north american" (the link still uses the real tag).
export function tagLabel(tag: string): string {
  return tag.replace(/-/g, ' ');
}
