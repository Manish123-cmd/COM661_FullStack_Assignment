import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected auth = inject(AuthService);

  constructor() {
    // Restored session: confirm the token with the backend and refresh user_id.
    if (this.auth.isLoggedIn()) {
      this.auth.loadProfile().subscribe();
    }
  }
}
