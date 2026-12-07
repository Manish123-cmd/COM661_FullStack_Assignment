import { Component, input } from '@angular/core';

import { Icon, IconName } from '../icon/icon';

// Consistent "nothing here" message. Buttons/links go inside the tag:
//   <app-empty-state icon="search" title="No recipes found" message="Try fewer filters.">
//     <a routerLink="/recipes" class="btn btn-primary">Browse all</a>
//   </app-empty-state>
@Component({
  selector: 'app-empty-state',
  imports: [Icon],
  template: `
    <div class="rf-empty">
      <span class="rf-empty-icon"><app-icon [name]="icon()" [size]="22" /></span>
      <h2 class="rf-empty-title">{{ title() }}</h2>
      @if (message()) {
        <p class="rf-empty-text">{{ message() }}</p>
      }
      <div class="d-flex flex-wrap justify-content-center gap-2">
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    .rf-empty {
      padding: 48px 16px;
      text-align: center;
    }

    .rf-empty-icon {
      display: inline-grid;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-bottom: 16px;
      border-radius: 12px;
      background: var(--rf-raised);
      color: var(--rf-brown);
    }

    .rf-empty-title {
      margin: 0 0 8px;
      font-size: 1.125rem;
      font-weight: 500;
    }

    .rf-empty-text {
      max-width: 28rem;
      margin: 0 auto 16px;
      color: var(--rf-brown);
    }
  `,
})
export class EmptyState {
  icon = input<IconName>('chef');
  title = input.required<string>();
  message = input<string | null>(null);
}
