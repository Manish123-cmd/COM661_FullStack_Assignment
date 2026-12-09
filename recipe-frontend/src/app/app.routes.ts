import { Routes } from '@angular/router';

import { Home } from './pages/home/home';
import { RecipeList } from './pages/recipe-list/recipe-list';
import { RecipeDetail } from './pages/recipe-detail/recipe-detail';
import { adminGuard } from './guards/admin.guard';
import { authGuard } from './guards/auth.guard';
import { Login } from './pages/login/login';
import { MyReviews } from './pages/my-reviews/my-reviews';
import { Register } from './pages/register/register';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
  { path: '', component: Home, title: 'Recipe Finder', pathMatch: 'full' },
  { path: 'recipes', component: RecipeList, title: 'Recipes' },
  { path: 'recipes/:id', component: RecipeDetail, title: 'Recipe' },
  { path: 'login', component: Login, title: 'Log in' },
  { path: 'register', component: Register, title: 'Register' },
  { path: 'my-reviews', component: MyReviews, title: 'My reviews', canActivate: [authGuard] },
  // Admin area (lazy-loaded): one layout with a sidebar around every admin page; admins only.
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadChildren: () => import('./pages/admin/admin.routes').then(m => m.ADMIN_ROUTES),
  },
  { path: '**', component: NotFound, title: 'Page not found' },
];
