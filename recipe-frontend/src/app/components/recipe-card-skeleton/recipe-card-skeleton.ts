import { Component } from '@angular/core';

// Grey placeholder with the same shape as RecipeCard, shown while recipes load.
// Hidden from screen readers; the page announces "Loading…" separately.
@Component({
  selector: 'app-recipe-card-skeleton',
  template: `
    <div class="card h-100" aria-hidden="true">
      <div class="card-body placeholder-glow">
        <span class="placeholder col-9 placeholder-lg mb-2"></span>
        <span class="placeholder col-6 mb-3"></span>
        <div class="mb-2"><span class="placeholder col-4"></span></div>
        <div class="mb-4"><span class="placeholder col-5"></span></div>
        <span class="placeholder col-3 me-1 rounded-pill"></span>
        <span class="placeholder col-3 me-1 rounded-pill"></span>
        <span class="placeholder col-2 rounded-pill"></span>
      </div>
    </div>
  `,
})
export class RecipeCardSkeleton {}
