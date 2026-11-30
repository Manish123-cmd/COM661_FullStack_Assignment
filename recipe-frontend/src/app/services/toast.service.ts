import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'info';

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
}

const DEFAULT_DURATION_MS = 5000;
const MAX_TOASTS = 4;

// Short confirmation messages ("Review posted") shown in the corner by the
// <app-toasts> component in app.html. Errors stay inline next to what failed.
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  private items = signal<Toast[]>([]);

  readonly toasts = this.items.asReadonly();

  success(message: string): void {
    this.show(message, 'success');
  }

  info(message: string): void {
    this.show(message, 'info');
  }

  dismiss(id: number): void {
    this.items.update(toasts => toasts.filter(toast => toast.id !== id));
  }

  private show(message: string, kind: ToastKind): void {
    const id = this.nextId++;
    // Keep only the newest few so they never cover the page.
    this.items.update(toasts => [...toasts, { id, message, kind }].slice(-MAX_TOASTS));
    setTimeout(() => this.dismiss(id), DEFAULT_DURATION_MS);
  }
}
