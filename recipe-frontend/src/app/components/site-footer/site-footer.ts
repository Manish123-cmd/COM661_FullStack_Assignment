import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

// Site-wide footer: brand, quick links, recipe shortcuts and project info.
@Component({
  selector: 'app-site-footer',
  imports: [RouterLink],
  templateUrl: './site-footer.html',
  styleUrl: './site-footer.css',
})
export class SiteFooter {
  protected auth = inject(AuthService);
  protected readonly year = new Date().getFullYear();
  protected readonly repoUrl = 'https://github.com/Manish123-cmd/COM661_FullStack_Assignment';
}
