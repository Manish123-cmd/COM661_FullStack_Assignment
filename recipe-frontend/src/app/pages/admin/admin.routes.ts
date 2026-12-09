import { Routes } from '@angular/router';

import { adminGuard } from '../../guards/admin.guard';
import { AdminAnalytics } from '../admin-analytics/admin-analytics';
import { RecipeForm } from '../recipe-form/recipe-form';
import { AdminLayout } from './admin-layout';
import { AdminRecipes } from './admin-recipes';
import { AdminReviews } from './admin-reviews';

/** The admin area, loaded only when an admin opens it. */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayout,
    canActivateChild: [adminGuard],
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      { path: 'overview', component: AdminAnalytics, title: 'Admin overview' },
      { path: 'recipes', component: AdminRecipes, title: 'Admin recipes' },
      { path: 'recipes/new', component: RecipeForm, title: 'Add recipe' },
      { path: 'recipes/:id/edit', component: RecipeForm, title: 'Edit recipe' },
      { path: 'reviews', component: AdminReviews, title: 'Admin reviews' },
      { path: 'analytics', redirectTo: 'overview' },   // old link
    ],
  },
];
