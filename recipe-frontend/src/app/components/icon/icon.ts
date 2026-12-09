import { Component, input } from '@angular/core';

export type IconName =
  | 'timer'
  | 'arrow-left'
  | 'arrow-right'
  | 'arrow-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'search'
  | 'star'
  | 'alert'
  | 'book'
  | 'grid'
  | 'chef'
  | 'message'
  | 'pencil'
  | 'plus'
  | 'trash'
  | 'eye'
  | 'chart'
  | 'home'
  | 'image';

/**
 * Line icons (paths from lucide, ISC licence), one size and one stroke across
 * the site. They take the colour of the surrounding text and are decorative
 * (aria-hidden): put the meaning in the text next to them.
 */
@Component({
  selector: 'app-icon',
  host: { style: 'display: contents' },
  template: `
    <svg class="rf-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
         [attr.width]="size()" [attr.height]="size()" fill="none" stroke="currentColor"
         stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
         aria-hidden="true" focusable="false">
      @switch (name()) {
        @case ('timer') {
          <line x1="10" x2="14" y1="2" y2="2" /><line x1="12" x2="15" y1="14" y2="11" /><circle cx="12" cy="14" r="8" />
        }
        @case ('arrow-left') { <path d="m12 19-7-7 7-7" /><path d="M19 12H5" /> }
        @case ('arrow-right') { <path d="M5 12h14" /><path d="m12 5 7 7-7 7" /> }
        @case ('arrow-down') { <path d="M12 5v14" /><path d="m19 12-7 7-7-7" /> }
        @case ('chevron-left') { <path d="m15 18-6-6 6-6" /> }
        @case ('chevron-right') { <path d="m9 18 6-6-6-6" /> }
        @case ('search') { <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /> }
        @case ('star') {
          <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
        }
        @case ('alert') {
          <circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="8" y2="12" /><line x1="12" x2="12.01" y1="16" y2="16" />
        }
        @case ('book') {
          <path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
        }
        @case ('grid') {
          <rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" />
        }
        @case ('chef') {
          <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z" /><path d="M6 17h12" />
        }
        @case ('plus') { <path d="M12 5v14" /><path d="M5 12h14" /> }
        @case ('trash') { <path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /> }
        @case ('eye') { <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" /><circle cx="12" cy="12" r="3" /> }
        @case ('chart') { <path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 16v-4" /><path d="M12 16V8" /><path d="M17 16v-7" /> }
        @case ('home') { <path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /> }
        @case ('image') { <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21" /> }
        @case ('message') { <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /> }
        @case ('pencil') {
          <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" />
        }
      }
    </svg>
  `,
})
export class Icon {
  name = input.required<IconName>();
  size = input(16);
}
