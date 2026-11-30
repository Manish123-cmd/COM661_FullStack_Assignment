import { Routes } from '@angular/router';

import { RecipeList } from './pages/recipe-list/recipe-list';
import { RecipeDetail } from './pages/recipe-detail/recipe-detail';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
  { path: '', redirectTo: 'recipes', pathMatch: 'full' },
  { path: 'recipes', component: RecipeList, title: 'Recipes' },
  { path: 'recipes/:id', component: RecipeDetail, title: 'Recipe' },
  { path: '**', component: NotFound, title: 'Page not found' },
];
