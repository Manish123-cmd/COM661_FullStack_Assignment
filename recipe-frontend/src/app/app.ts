import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ViewportScroller } from '@angular/common';
import { filter } from 'rxjs';

import { SiteFooter } from './components/site-footer/site-footer';
import { Toasts } from './components/toasts/toasts';
import { Magnetic } from './directives/magnetic';
import { ScrollTrigger, gsap } from './animation/gsap';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';

type MenuName = 'admin' | 'user';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SiteFooter, Toasts, Magnetic],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class App {
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private injector = inject(Injector);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  // Mobile panel (below the lg breakpoint) and the desktop dropdowns.
  menuOpen = signal(false);
  openMenu = signal<MenuName | null>(null);
  private menuToggle = viewChild<ElementRef<HTMLButtonElement>>('menuToggle');

  private url = signal(this.router.url);
  onAdminPage = computed(() => this.url().startsWith('/admin'));
  initial = computed(() => (this.auth.currentUser()?.username.charAt(0) ?? '').toUpperCase());

  constructor() {
    // Restored session: confirm the token with the backend and refresh user_id.
    if (this.auth.isLoggedIn()) {
      this.auth.loadProfile().subscribe();
    }

    // After any navigation: close menus and remember the URL (for the Admin dot).
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(event => {
        // A new page (not just new query params, like the book's page): fade it up.
        const path = event.urlAfterRedirects.split(/[?#]/)[0];
        if (event.id > 1 && path !== this.url().split(/[?#]/)[0]) {
          this.fadeInMain();
        }
        this.url.set(event.urlAfterRedirects);
        this.closeAll();
      });

    // Router anchor scrolling ignores CSS scroll-padding, so give it the same
    // offset: land just below the sticky pill.
    inject(ViewportScroller).setOffset(() => {
      const pill = this.host.nativeElement.querySelector('.rf-nav');
      return [0, pill ? pill.getBoundingClientRect().bottom + 16 : 0];
    });
  }

  /** Route change: the page content rises in (not the navbar or footer). */
  private fadeInMain(): void {
    const main = this.host.nativeElement.querySelector('main');
    if (!main || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    gsap.fromTo(main, { y: 16, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: 0.4,
      ease: 'power2.out',
      overwrite: true,
      clearProps: 'transform,opacity',
      // Triggers measured during the rise were 16px off: measure again.
      onComplete: () => ScrollTrigger.refresh(),
    });
  }

  // ------------------------------------------------------------ dropdowns

  toggleMenu(name: MenuName): void {
    if (this.openMenu() === name) {
      this.openMenu.set(null);
      return;
    }
    this.menuOpen.set(false);
    this.openMenu.set(name);
    // Move focus into the menu so keyboard users can carry on (Enter/Space open it).
    afterNextRender(
      () => document.querySelector<HTMLElement>(`#${name}-menu .rf-menu-item`)?.focus(),
      { injector: this.injector },
    );
  }

  // Up/Down/Home/End move between the menu items.
  onMenuKeydown(event: KeyboardEvent): void {
    const items = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.rf-menu-item')];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      items[next]?.focus();
    }
  }

  // Tabbing out of a dropdown closes it.
  onMenuFocusOut(event: FocusEvent, name: MenuName): void {
    const box = event.currentTarget as HTMLElement;
    if (this.openMenu() === name && !box.contains(event.relatedTarget as Node | null)) {
      this.openMenu.set(null);
    }
  }

  toggleMobile(): void {
    this.openMenu.set(null);
    this.menuOpen.update(open => !open);
  }

  // Esc closes whatever is open and puts focus back on the button that opened it.
  onEscape(): void {
    const dropdown = this.openMenu();
    if (dropdown) {
      this.openMenu.set(null);
      document.getElementById(`${dropdown}-toggle`)?.focus();
    } else if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.menuToggle()?.nativeElement.focus();
    }
  }

  // Clicking/tapping anywhere outside the navbar closes its menus.
  onDocumentClick(event: MouseEvent): void {
    const wrap = this.host.nativeElement.querySelector('.nav-wrap');
    if (wrap && !wrap.contains(event.target as Node)) {
      this.closeAll();
    }
  }

  private closeAll(): void {
    this.menuOpen.set(false);
    this.openMenu.set(null);
  }

  // Move keyboard focus into <main> (a plain #fragment link would go through the router).
  skipToMain(event: Event): void {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  }

  logout(): void {
    this.closeAll();
    this.auth.logout();
    this.toast.info('You have been logged out.');
  }
}
