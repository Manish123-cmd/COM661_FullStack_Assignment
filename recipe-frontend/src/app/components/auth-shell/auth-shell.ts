import { Component } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

/** Small leaf/herb shapes floating near the screen edges (decorative). */
interface Leaf {
  top: string;
  left: string;
  size: number;
  rot: number;
  color: 'green' | 'yellow';
  delay: string;
}

/**
 * Frosted "glass" layout for the login and register pages: a soft green page
 * background with drifting blobs and a few floating leaves, and the page's
 * form card (projected content) centred below the navbar, with a large, very
 * faint logo watermark behind it.
 */
@Component({
  selector: 'app-auth-shell',
  imports: [NgTemplateOutlet],
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.css',
})
export class AuthShell {
  readonly logo = 'images/logo-transparent.png';

  // Kept to the outer edges, well away from the centred form card.
  readonly pageLeaves: Leaf[] = [
    { top: '14%', left: '6%', size: 34, rot: -25, color: 'green', delay: '0s' },
    { top: '72%', left: '4%', size: 26, rot: 40, color: 'yellow', delay: '-3s' },
    { top: '22%', left: '92%', size: 30, rot: 20, color: 'yellow', delay: '-5s' },
    { top: '80%', left: '90%', size: 38, rot: -40, color: 'green', delay: '-2s' },
    { top: '48%', left: '97%', size: 20, rot: 70, color: 'green', delay: '-7s' },
  ];
}
