import { Component, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

/** Small leaf/herb shapes floating around the page (decorative). */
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
 * background with drifting blobs and floating leaves, and a glass panel with
 * the page's form card (projected content) on the left and an illustration on
 * the right. The illustration is public/images/auth-illustration.webp; until
 * that file exists the logo on a glowing circle is shown instead.
 */
@Component({
  selector: 'app-auth-shell',
  imports: [NgTemplateOutlet],
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.css',
})
export class AuthShell {
  readonly illustration = 'images/auth-illustration.webp';
  readonly logo = 'images/logo-transparent.png';
  /** True once the illustration failed to load (file not there yet). */
  illustrationMissing = signal(false);

  readonly pageLeaves: Leaf[] = [
    { top: '14%', left: '6%', size: 34, rot: -25, color: 'green', delay: '0s' },
    { top: '72%', left: '4%', size: 26, rot: 40, color: 'yellow', delay: '-3s' },
    { top: '22%', left: '92%', size: 30, rot: 20, color: 'yellow', delay: '-5s' },
    { top: '80%', left: '90%', size: 38, rot: -40, color: 'green', delay: '-2s' },
    { top: '48%', left: '97%', size: 20, rot: 70, color: 'green', delay: '-7s' },
  ];

  readonly artLeaves: Leaf[] = [
    { top: '12%', left: '18%', size: 30, rot: -30, color: 'green', delay: '-1s' },
    { top: '18%', left: '78%', size: 24, rot: 35, color: 'yellow', delay: '-4s' },
    { top: '68%', left: '12%', size: 22, rot: 60, color: 'yellow', delay: '-6s' },
    { top: '74%', left: '82%', size: 32, rot: -15, color: 'green', delay: '-2.5s' },
  ];
}
