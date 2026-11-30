// These interfaces mirror the JSON returned by the Flask backend.

export interface Nutrition {
  calories: number;
  total_fat_pdv: number;
  sugar_pdv: number;
  sodium_pdv: number;
  protein_pdv: number;
  saturated_fat_pdv: number;
  carbohydrates_pdv: number;
}

export interface Review {
  review_id: string;
  source: 'food.com' | 'application' | string;
  rating: number;
  comment: string;
  date: string;
  // Present on reviews imported from food.com
  source_user_id?: number;
  // Present on reviews written through this application
  user_id?: string;
  username?: string;
}

export interface Recipe {
  recipe_id: number;
  name: string;
  minutes: number;
  ingredients: string[];
  steps: string[];
  tags: string[];
  nutrition: Nutrition;
  reviews: Review[];
}

// Response of GET /guest/recipes
export interface RecipePage {
  page: number;
  limit: number;
  total: number;
  recipes: Recipe[];
}

// Response of GET /guest/recipes/<id>/reviews
export interface RecipeReviews {
  recipe_id: number;
  reviews: Review[];
}

// Query string options accepted by GET /guest/recipes
export interface RecipeFilters {
  ingredient?: string;
  tag?: string;
  max_minutes?: number | null;
  page?: number;
  limit?: number;
}

// Average of the 1–5 ratings, or null when there are none.
export function averageRating(reviews: Review[] = []): number | null {
  const ratings = reviews
    .map(r => r.rating)
    .filter(r => typeof r === 'number' && r >= 1 && r <= 5);
  if (ratings.length === 0) {
    return null;
  }
  return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
}
