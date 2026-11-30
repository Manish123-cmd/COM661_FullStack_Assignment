import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { Toasts } from './components/toasts/toasts';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Toasts],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  protected readonly year = new Date().getFullYear();

  // Mobile navbar menu (below the lg breakpoint).
  menuOpen = signal(false);
  private menuToggle = viewChild<ElementRef<HTMLButtonElement>>('menuToggle');

  constructor() {
    // Restored session: confirm the token with the backend and refresh user_id.
    if (this.auth.isLoggedIn()) {
      this.auth.loadProfile().subscribe();
    }

    // Close the mobile menu after following a link.
    inject(Router)
      .events.pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  // Escape closes the menu and returns focus to the hamburger button.
  closeMenu(returnFocus: boolean): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    if (returnFocus) {
      this.menuToggle()?.nativeElement.focus();
    }
  }

  // Move keyboard focus into <main> (a plain #fragment link would go through the router).
  skipToMain(event: Event): void {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  }

  logout(): void {
    this.menuOpen.set(false);
    this.auth.logout();
    this.toast.info('You have been logged out.');
  }
}
