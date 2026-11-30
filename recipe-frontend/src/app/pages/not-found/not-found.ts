import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmptyState } from '../../components/states/empty-state';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, EmptyState],
  template: `
    <h1 class="visually-hidden">Page not found</h1>
    <app-empty-state icon="🍳" title="404 – this page doesn't exist"
                     message="The link may be broken, or the page may have moved.">
      <a routerLink="/" class="btn btn-primary">Go to home</a>
      <a routerLink="/recipes" class="btn btn-outline-primary">Browse recipes</a>
    </app-empty-state>
  `,
})
export class NotFound {}
