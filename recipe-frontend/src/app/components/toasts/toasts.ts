import { Component, inject } from '@angular/core';

import { ToastService } from '../../services/toast.service';

// Renders ToastService messages with Bootstrap's toast styles (no Bootstrap JS).
// The container is always in the page and is a polite live region, so screen
// readers announce each new message without moving focus.
@Component({
  selector: 'app-toasts',
  template: `
    <div class="toast-container position-fixed bottom-0 end-0 p-3" role="status" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <!-- Colours: .toast-success / .toast-info in styles.css -->
        <div class="toast show border-0" [class]="'toast-' + toast.kind">
          <div class="d-flex align-items-start">
            <div class="toast-body">
              <span aria-hidden="true" class="me-1">{{ toast.kind === 'success' ? '✓' : 'ℹ' }}</span>
              {{ toast.message }}
            </div>
            <button type="button" class="btn-close btn-close-white me-2 mt-2 flex-shrink-0"
                    aria-label="Dismiss notification" (click)="toastService.dismiss(toast.id)"></button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .toast-container {
      z-index: 1090;
      max-width: 100%;
    }
  `,
})
export class Toasts {
  protected toastService = inject(ToastService);
}
