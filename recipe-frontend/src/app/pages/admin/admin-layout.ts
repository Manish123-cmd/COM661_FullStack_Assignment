import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Icon } from '../../components/icon/icon';
import { AuthService } from '../../services/auth.service';
import { AdminAccess } from './admin-access';

/**
 * Shell of the admin area: a sidebar (a tab bar on phones) with Overview,
 * Recipes, Reviews and "Add recipe", and the admin page beside it.
 * If the backend refuses admin access (403), the page is replaced by a
 * short message with a way home.
 */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayout {
  protected auth = inject(AuthService);
  protected access = inject(AdminAccess);
  private router = inject(Router);

  private url = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** "Recipes" stays lit on the list and while editing one, not while adding (that has its own button). */
  protected recipesActive = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return path.startsWith('/admin/recipes') && path !== '/admin/recipes/new';
  });

  constructor() {
    this.access.denied.set(false);
  }
}
