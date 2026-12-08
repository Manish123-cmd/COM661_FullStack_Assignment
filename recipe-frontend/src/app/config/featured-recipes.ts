// Recipes shown as photos in the home page hero ("falling recipe photos").
// Photos: public/images/recipes/<recipeId>.webp (1200×800); credits in CREDITS.md there.
//
// To add a dish: put its photo in that folder and add one entry here.
// The hero picks a matching card layout for 1–8 cards automatically.
export interface FeaturedRecipe {
  recipeId: number;
  name: string;
  image: string;
  /** Short description of the photo itself (what is visible). */
  alt: string;
}

export const FEATURED_RECIPES: FeaturedRecipe[] = [
  {
    recipeId: 326416,
    name: 'Rich No Boil Lasagne',
    image: 'images/recipes/326416.webp',
    alt: 'Slice of lasagne with a basil leaf on a white plate',
  },
  {
    recipeId: 179233,
    name: 'Authentic Chicken Parmesan',
    image: 'images/recipes/179233.webp',
    alt: 'Breaded chicken parmesan with melted cheese and broccoli',
  },
  {
    recipeId: 41142,
    name: 'Honey Hoisin BBQ Salmon',
    image: 'images/recipes/41142.webp',
    alt: 'Seared salmon fillet topped with cucumber salsa on wilted greens',
  },
  {
    recipeId: 23247,
    name: 'Greek Bean Soup',
    image: 'images/recipes/23247.webp',
    alt: 'Hands holding a bowl of hearty stew with carrots and herbs',
  },
  {
    recipeId: 114993,
    name: 'Gooey Cinnamon Rolls',
    image: 'images/recipes/114993.webp',
    alt: 'Tray of cinnamon rolls drizzled with white icing',
  },
  {
    recipeId: 228641,
    name: 'Perfect Blueberry Pie Filling',
    image: 'images/recipes/228641.webp',
    alt: 'Slice of dark berry tart on a decorative white plate',
  },
  {
    recipeId: 66421,
    name: 'Strawberry Orange Banana Frappe',
    image: 'images/recipes/66421.webp',
    alt: 'Pink strawberry smoothie in a glass mason jar',
  },
];

/**
 * The five dishes in the home page "Top rated" photo carousel. The page sorts
 * them by rating, then number of reviews, using live data from the API.
 */
export const TOP_RATED_PHOTOS: FeaturedRecipe[] = [
  {
    recipeId: 107239,
    name: 'Bacon Wrapped Steak With Balsamic Onion Sauce',
    image: 'images/recipes/107239.webp',
    alt: 'Bacon-wrapped steak topped with caramelised onions, with broccolini and mashed potato',
  },
  {
    recipeId: 326416,
    name: 'Rich No Boil Lasagne',
    image: 'images/recipes/326416.webp',
    alt: 'Slice of lasagne with a basil leaf on a white plate',
  },
  {
    recipeId: 364590,
    name: 'Lazy Day Overnight Lasagna',
    image: 'images/recipes/364590.webp',
    alt: 'Slice of cheesy lasagne sprinkled with parsley',
  },
  {
    recipeId: 45691,
    name: 'Almost KFC Coleslaw',
    image: 'images/recipes/45691.webp',
    alt: 'Bowl of creamy coleslaw with a lemon wedge',
  },
  {
    recipeId: 61171,
    name: 'Apple Bars',
    image: 'images/recipes/61171.webp',
    alt: 'Apple and oat crumble bar on a plate',
  },
];
