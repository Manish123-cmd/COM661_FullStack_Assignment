import { Nutrition } from './recipe';

// Body of PUT /admin/recipes/<recipe_id>. All numbers must be JSON numbers.
export interface RecipeInput {
  name: string;
  minutes: number;
  ingredients: string[];
  steps: string[];
  tags: string[];
  nutrition: Nutrition;
}

// Body of POST /admin/recipes
export interface NewRecipe extends RecipeInput {
  recipe_id: number;
}

// 201 response of POST /admin/recipes
export interface CreateRecipeResponse {
  message: string;
  recipe_id: number;
}

export interface RecipeRating {
  recipe_id: number;
  name: string;
  rated_reviews: number;
  average_rating: number | null;
}

export interface TagCount {
  tag: string;
  recipe_count: number;
}

// Response of GET /admin/analytics
export interface Analytics {
  total_recipes: number;
  total_reviews: number;
  rated_reviews: number;
  average_rating: number | null;
  recipe_ratings: RecipeRating[];
  tag_summary: TagCount[];
}
