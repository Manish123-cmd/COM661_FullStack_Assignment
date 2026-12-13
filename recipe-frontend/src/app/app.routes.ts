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

// Titles become "<title> | Recipe Finder" (SeoTitleStrategy). data.description
// overrides the site description; data.noindex keeps a page out of search results.
const NOINDEX = { noindex: true };

export const routes: Routes = [
  { path: '', component: Home, title: 'Search recipes by ingredient', pathMatch: 'full' },
  {
    path: 'recipes',
    component: RecipeList,
    title: 'Recipes',
    data: {
      description:
        'Browse and search 110 recipes by ingredient, category and cooking time, ' +
        'with ratings and real reviews.',
    },
  },
  // The recipe page sets its own title, description and JSON-LD once the recipe loads.
  { path: 'recipes/:id', component: RecipeDetail, title: 'Recipe' },
  { path: 'login', component: Login, title: 'Log in', data: NOINDEX },
  { path: 'register', component: Register, title: 'Register', data: NOINDEX },
  {
    path: 'my-reviews',
    component: MyReviews,
    title: 'My reviews',
    canActivate: [authGuard],
    data: NOINDEX,
  },
  // Admin area (lazy-loaded): one layout with a sidebar around every admin page; admins only.
  {
    path: 'admin',
    canActivate: [adminGuard],
    data: NOINDEX,
    loadChildren: () => import('./pages/admin/admin.routes').then(m => m.ADMIN_ROUTES),
  },
  { path: '**', component: NotFound, title: 'Page not found', data: NOINDEX },
];
