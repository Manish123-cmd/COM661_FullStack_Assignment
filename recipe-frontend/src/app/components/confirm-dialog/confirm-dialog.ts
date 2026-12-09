import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';

/**
 * Confirmation for destructive admin actions, in a native <dialog> (focus is
 * kept inside and Esc cancels). With `requireText`, the confirm button only
 * works once that text is typed (case and spaces ignored).
 *   <app-confirm-dialog [open]="!!pending()" title="Delete recipe?" ... (confirm)="..." (cancel)="..." />
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog class="cd" (cancel)="onCancel($event)" (close)="closed()" aria-labelledby="cd-title">
      <h2 id="cd-title" class="cd-title">{{ title() }}</h2>
      <p class="cd-text">{{ message() }}</p>
      @if (requireText()) {
        <label for="cd-input" class="form-label cd-label">Type <strong>{{ requireText() }}</strong> to confirm</label>
        <input id="cd-input" class="form-control" autocomplete="off" [value]="typed()"
               (input)="typed.set($any($event.target).value)" (keydown.enter)="tryConfirm()">
      }
      @if (error()) {
        <p class="cd-error" role="alert">{{ error() }}</p>
      }
      <div class="cd-actions">
        <button type="button" class="btn btn-outline-secondary" (click)="onCancel()" [disabled]="busy()">Cancel</button>
        <button type="button" class="btn btn-danger" (click)="tryConfirm()" [disabled]="busy() || !matches()">
          @if (busy()) {<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
          {{ confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    .cd {
      width: min(460px, calc(100vw - 32px));
      padding: 24px;
      border: 1px solid var(--rf-border);
      border-radius: 16px;
      background: var(--rf-card);
      color: var(--rf-ink);
      box-shadow: 0 24px 60px rgba(var(--rf-ink-rgb), 0.22);
    }
    .cd::backdrop {
      background: rgba(31, 27, 22, 0.4);
      backdrop-filter: blur(2px);
    }
    .cd-title {
      margin: 0 0 8px;
      font-size: 1.25rem;
      font-weight: 600;
    }
    .cd-text {
      margin: 0 0 16px;
      color: var(--rf-brown);
    }
    .cd-label {
      font-size: 0.875rem;
    }
    .cd-error {
      margin: 12px 0 0;
      color: #a3332a;
      font-size: 0.875rem;
    }
    .cd-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 20px;
    }
  `,
})
export class ConfirmDialog {
  open = input(false);
  title = input.required<string>();
  message = input('');
  confirmLabel = input('Delete');
  requireText = input<string | null>(null);
  busy = input(false);
  error = input<string | null>(null);
  confirm = output<void>();
  cancel = output<void>();

  protected typed = signal('');
  protected matches = computed(() => {
    const need = this.requireText();
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
    return !need || norm(this.typed()) === norm(need);
  });

  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        this.typed.set('');
        el.showModal();
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }

  protected tryConfirm(): void {
    if (this.matches() && !this.busy()) {
      this.confirm.emit();
    }
  }

  protected onCancel(event?: Event): void {
    event?.preventDefault();      // Esc: let the parent decide (it may be busy)
    if (!this.busy()) {
      this.cancel.emit();
    }
  }

  protected closed(): void {
    if (this.open()) {
      this.cancel.emit();
    }
  }
}
