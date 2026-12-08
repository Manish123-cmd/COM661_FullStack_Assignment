// The twelve recipes bound as cookbooks in the Home page book orbit
// (components/book-orbit). Three per category, so each chip shows 3.
//
// Covers are cloth colours from the kitchen: tomato, olive, mustard, cream...
// `cover` is the cloth, `spine` a darker shade of it, `endpaper` the inside of
// the cover and `ink` the title colour on the cloth (4.5:1 or better).
// Recipes with a photo in public/images/recipes show it on the cover; the
// others show a plate with the cooking time.

export type ShelfCategory = 'Mains' | 'Soups & salads' | 'Baking' | 'Drinks';

export interface ShelfBook {
  recipeId: number;
  title: string;
  category: ShelfCategory;
  cover: string;
  spine: string;
  endpaper: string;
  ink: string;
  image?: string;
}

export const SHELF_CATEGORIES: ShelfCategory[] = ['Mains', 'Soups & salads', 'Baking', 'Drinks'];

export const SHELF_BOOKS: ShelfBook[] = [
  {
    recipeId: 326416, title: 'Rich No Boil Lasagne', category: 'Mains',
    cover: '#b8432f', spine: '#93321f', endpaper: '#f3e3c8', ink: '#fdf6ea',
    image: 'images/recipes/326416.webp',
  },
  {
    recipeId: 166973, title: 'Creamy Cucumber Salad', category: 'Soups & salads',
    cover: '#dfe6cf', spine: '#b9c4a4', endpaper: '#3e5a35', ink: '#24341f',
  },
  {
    recipeId: 114993, title: 'Gooey Cinnamon Rolls', category: 'Baking',
    cover: '#e7c46a', spine: '#c9a446', endpaper: '#7a3f1d', ink: '#2e2111',
    image: 'images/recipes/114993.webp',
  },
  {
    recipeId: 66421, title: 'Strawberry Orange Banana Frappe', category: 'Drinks',
    cover: '#f0c9c0', spine: '#d9a89c', endpaper: '#b8432f', ink: '#3a1d17',
    image: 'images/recipes/66421.webp',
  },
  {
    recipeId: 179233, title: 'Authentic Chicken Parmesan', category: 'Mains',
    cover: '#2f4a36', spine: '#203527', endpaper: '#e7c46a', ink: '#f4efe3',
    image: 'images/recipes/179233.webp',
  },
  {
    recipeId: 23247, title: 'Greek Bean Soup', category: 'Soups & salads',
    cover: '#a9532a', spine: '#8a421f', endpaper: '#f1e6d2', ink: '#fff8ee',
    image: 'images/recipes/23247.webp',
  },
  {
    recipeId: 77427, title: 'Chocolate Truffle Cheesecake', category: 'Baking',
    cover: '#4a2c22', spine: '#331e17', endpaper: '#e9c7a8', ink: '#f6e7d6',
  },
  {
    recipeId: 269750, title: 'Moscow Hot Chocolate', category: 'Drinks',
    cover: '#8a5a3c', spine: '#6e462e', endpaper: '#f2e1cb', ink: '#fbf1e4',
  },
  {
    recipeId: 41142, title: 'Honey Hoisin BBQ Salmon', category: 'Mains',
    cover: '#f2ead9', spine: '#d6cbb4', endpaper: '#b8432f', ink: '#2a231b',
    image: 'images/recipes/41142.webp',
  },
  {
    recipeId: 10757, title: 'Fresh Tomato and Corn Salad', category: 'Soups & salads',
    cover: '#e9b949', spine: '#c99a2e', endpaper: '#2f4a36', ink: '#2b2210',
  },
  {
    recipeId: 228641, title: 'Perfect Blueberry Pie Filling', category: 'Baking',
    cover: '#34406b', spine: '#252f52', endpaper: '#f0e4cf', ink: '#f3eee4',
    image: 'images/recipes/228641.webp',
  },
  {
    recipeId: 122785, title: 'Strawberry Cheesecake Shake', category: 'Drinks',
    cover: '#5f7044', spine: '#4a5834', endpaper: '#f3e3d6', ink: '#fbf8ef',
  },
];
