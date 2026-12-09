// Recipes shown as photos in the home page hero ("falling recipe photos").
// Photos: public/images/recipes/<recipeId>.webp (1200×800); credits in CREDITS.md there.
//
// To add a dish: put its photo in that folder and add one entry here.
// The hero picks a matching card layout for 1–8 cards automatically.
import { photoUrl } from '../utils/recipe-photo';

export interface FeaturedRecipe {
  recipeId: number;
  name: string;
  image: string;
  /** Short description of the photo itself (what is visible). */
  alt: string;
}

const FEATURED: Omit<FeaturedRecipe, 'image'>[] = [
  {
    recipeId: 326416,
    name: 'Rich No Boil Lasagne',
    alt: 'Slice of lasagne with a basil leaf on a white plate',
  },
  {
    recipeId: 179233,
    name: 'Authentic Chicken Parmesan',
    alt: 'Breaded chicken parmesan with melted cheese and broccoli',
  },
  {
    recipeId: 41142,
    name: 'Honey Hoisin BBQ Salmon',
    alt: 'Seared salmon fillet topped with cucumber salsa on wilted greens',
  },
  {
    recipeId: 23247,
    name: 'Greek Bean Soup',
    alt: 'Hands holding a bowl of hearty stew with carrots and herbs',
  },
  {
    recipeId: 114993,
    name: 'Gooey Cinnamon Rolls',
    alt: 'Tray of cinnamon rolls drizzled with white icing',
  },
  {
    recipeId: 228641,
    name: 'Perfect Blueberry Pie Filling',
    alt: 'Slice of dark berry tart on a decorative white plate',
  },
  {
    recipeId: 66421,
    name: 'Strawberry Orange Banana Frappe',
    alt: 'Pink strawberry smoothie in a glass mason jar',
  },
];

/**
 * The five dishes in the home page "Top rated" photo carousel. The page sorts
 * them by rating, then number of reviews, using live data from the API.
 */
const TOP_RATED: Omit<FeaturedRecipe, 'image'>[] = [
  {
    recipeId: 107239,
    name: 'Bacon Wrapped Steak With Balsamic Onion Sauce',
    alt: 'Bacon-wrapped steak topped with caramelised onions, with broccolini and mashed potato',
  },
  {
    recipeId: 326416,
    name: 'Rich No Boil Lasagne',
    alt: 'Slice of lasagne with a basil leaf on a white plate',
  },
  {
    recipeId: 364590,
    name: 'Lazy Day Overnight Lasagna',
    alt: 'Slice of cheesy lasagne sprinkled with parsley',
  },
  {
    recipeId: 45691,
    name: 'Almost KFC Coleslaw',
    alt: 'Bowl of creamy coleslaw with a lemon wedge',
  },
  {
    recipeId: 61171,
    name: 'Apple Bars',
    alt: 'Apple and oat crumble bar on a plate',
  },
];

/** Only dishes whose photo exists (generated manifest), with its URL filled in. */
function withPhotos(list: Omit<FeaturedRecipe, 'image'>[]): FeaturedRecipe[] {
  return list.flatMap(r => {
    const image = photoUrl(r.recipeId);
    return image ? [{ ...r, image }] : [];
  });
}

export const FEATURED_RECIPES: FeaturedRecipe[] = withPhotos(FEATURED);
export const TOP_RATED_PHOTOS: FeaturedRecipe[] = withPhotos(TOP_RATED);
