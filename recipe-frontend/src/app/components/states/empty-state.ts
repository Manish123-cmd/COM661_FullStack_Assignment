import { Component, input } from '@angular/core';

// Consistent "nothing here" message. Buttons/links go inside the tag:
//   <app-empty-state icon="🔍" title="No recipes found" message="Try fewer filters.">
//     <a routerLink="/recipes" class="btn btn-primary">Browse all</a>
//   </app-empty-state>
@Component({
  selector: 'app-empty-state',
  template: `
    <div class="text-center py-5 px-3">
      <div class="display-5 mb-2" aria-hidden="true">{{ icon() }}</div>
      <h2 class="h5">{{ title() }}</h2>
      @if (message()) {
        <p class="text-muted mb-3">{{ message() }}</p>
      }
      <div class="d-flex flex-wrap justify-content-center gap-2">
        <ng-content />
      </div>
    </div>
  `,
})
export class EmptyState {
  icon = input('🍽️');
  title = input.required<string>();
  message = input<string | null>(null);
}
