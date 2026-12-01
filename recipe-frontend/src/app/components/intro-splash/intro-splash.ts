import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

const SEEN_KEY = 'rf-intro-seen';
const SHOW_MS = 2200;          // logo + letters + underline
const SHOW_MS_REDUCED = 600;   // reduced motion: just the logo
const FADE_MS = 500;

/**
 * Full-screen intro shown when the home page opens, once per browser session.
 * The logo drops in, "Recipe Finder" reveals letter by letter, a yellow
 * underline grows, then everything fades out. "Skip" or Esc ends it early.
 */
@Component({
  selector: 'app-intro-splash',
  templateUrl: './intro-splash.html',
  styleUrl: './intro-splash.css',
  host: {
    '(document:keydown.escape)': 'skip()',
  },
})
export class IntroSplash {
  private injector = inject(Injector);

  /** Emitted once the splash has gone (or straight away if it isn't shown). */
  done = output<void>();

  readonly letters = [...'Recipe Finder'];
  visible = signal(false);
  leaving = signal(false);

  private skipButton = viewChild<ElementRef<HTMLButtonElement>>('skipButton');
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    // Decide straight away (not after rendering), so the home page never
    // flashes on screen before the splash covers it.
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === '1';
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      seen = false; // storage blocked: just show it
    }
    this.visible.set(!seen);

    afterNextRender(() => {
      if (seen) {
        this.done.emit();
        return;
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.documentElement.classList.add('rf-splash-open'); // no page scrolling underneath
      this.timers.push(setTimeout(() => this.skip(), reduced ? SHOW_MS_REDUCED : SHOW_MS));
      // Keyboard users can act on it straight away.
      afterNextRender(() => this.skipButton()?.nativeElement.focus({ preventScroll: true }), {
        injector: this.injector,
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.timers.forEach(clearTimeout);
      document.documentElement.classList.remove('rf-splash-open');
    });
  }

  /** Fade out now (Skip button, Esc, or the timer). */
  skip(): void {
    if (!this.visible() || this.leaving()) {
      return;
    }
    const hadFocus = this.skipButton()?.nativeElement === document.activeElement;
    this.leaving.set(true);
    document.documentElement.classList.remove('rf-splash-open');
    this.timers.push(
      setTimeout(() => {
        this.visible.set(false);
        if (hadFocus) {
          // Don't leave focus on a button that no longer exists.
          document.getElementById('main-content')?.focus({ preventScroll: true });
        }
        this.done.emit();
      }, FADE_MS),
    );
  }
}
