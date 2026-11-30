import { Routes } from '@angular/router';

import { RecipeList } from './pages/recipe-list/recipe-list';
import { RecipeDetail } from './pages/recipe-detail/recipe-detail';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
  { path: '', redirectTo: 'recipes', pathMatch: 'full' },
  { path: 'recipes', component: RecipeList, title: 'Recipes' },
  { path: 'recipes/:id', component: RecipeDetail, title: 'Recipe' },
  { path: 'login', component: Login, title: 'Log in' },
  { path: 'register', component: Register, title: 'Register' },
  { path: '**', component: NotFound, title: 'Page not found' },
];
