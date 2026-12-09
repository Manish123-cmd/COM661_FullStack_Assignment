import { Component, computed, input, output } from '@angular/core';

import { Icon } from '../../components/icon/icon';

/** Previous / page numbers / Next, with gaps for long ranges (1 … 4 5 6 … 82). */
@Component({
  selector: 'app-admin-pager',
  imports: [Icon],
  template: `
    @if (pages() > 1) {
      <nav class="ap" [attr.aria-label]="label()">
        <button type="button" class="ap-btn" [disabled]="page() <= 1" (click)="go.emit(page() - 1)">
          <app-icon name="chevron-left" [size]="16" /><span class="ap-word">Previous</span>
        </button>
        @for (p of items(); track $index) {
          @if (p === 0) {
            <span class="ap-gap" aria-hidden="true">…</span>
          } @else {
            <button type="button" class="ap-btn ap-num" [class.is-on]="p === page()"
                    [attr.aria-current]="p === page() ? 'page' : null" [attr.aria-label]="'Page ' + p"
                    (click)="go.emit(p)">{{ p }}</button>
          }
        }
        <button type="button" class="ap-btn" [disabled]="page() >= pages()" (click)="go.emit(page() + 1)">
          <span class="ap-word">Next</span><app-icon name="chevron-right" [size]="16" />
        </button>
      </nav>
    }
  `,
  styles: `
    .ap {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 4px;
      margin-top: 20px;
    }
    .ap-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 36px;
      height: 36px;
      padding: 0 10px;
      border: 1px solid var(--rf-border);
      border-radius: 8px;
      background: var(--rf-card);
      color: var(--rf-ink);
      font-size: 0.875rem;
      justify-content: center;
    }
    .ap-btn:hover:not(:disabled) {
      background: var(--rf-raised);
    }
    .ap-btn:disabled {
      color: var(--rf-muted);
      opacity: 0.55;
    }
    .ap-btn.is-on {
      border-color: var(--rf-ink);
      background: var(--rf-ink);
      color: #fff;
    }
    .ap-btn:focus-visible {
      outline: 2px solid var(--rf-green-dark);
      outline-offset: 2px;
    }
    .ap-num {
      font-family: var(--rf-mono);
      font-variant-numeric: tabular-nums;
    }
    .ap-gap {
      padding: 0 4px;
      color: var(--rf-muted);
    }
    @media (max-width: 575.98px) {
      .ap-word {
        display: none;
      }
    }
  `,
})
export class AdminPager {
  page = input.required<number>();
  pages = input.required<number>();
  label = input('Pages');
  go = output<number>();

  /** Page numbers to show; 0 marks a gap. */
  protected items = computed(() => {
    const n = this.pages();
    const p = this.page();
    const keep = new Set([1, n, p - 1, p, p + 1].filter(x => x >= 1 && x <= n));
    const sorted = [...keep].sort((a, b) => a - b);
    const out: number[] = [];
    sorted.forEach((x, i) => {
      if (i > 0 && x - sorted[i - 1] > 1) {
        out.push(0);
      }
      out.push(x);
    });
    return out;
  });
}
