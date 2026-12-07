import { Component } from '@angular/core';

/**
 * Layout for the login and register pages: the page's form card (projected
 * content) centred below the navbar on the plain paper background, with a
 * large, very faint logo watermark behind it.
 */
@Component({
  selector: 'app-auth-shell',
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.css',
})
export class AuthShell {
  readonly logo = 'images/logo-transparent.png';
}
