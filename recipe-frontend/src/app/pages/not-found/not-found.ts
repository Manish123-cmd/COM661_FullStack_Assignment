import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="text-center py-5">
      <h1 class="display-4">404</h1>
      <p class="lead">Sorry, that page doesn't exist.</p>
      <a routerLink="/recipes" class="btn btn-primary">Go to recipes</a>
    </div>
  `,
})
export class NotFound {}
