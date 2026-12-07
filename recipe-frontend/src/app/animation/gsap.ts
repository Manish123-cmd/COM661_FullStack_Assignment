import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Shared GSAP setup. ScrollTrigger is registered once, here; components import
 * gsap and ScrollTrigger from this file, never from 'gsap' directly.
 *
 * Rules for components that animate:
 * - Only start GSAP in the browser, inside afterNextRender.
 * - Create every tween and trigger inside gsap.context() or gsap.matchMedia()
 *   and call .revert() on destroy, so leaving the page and coming back never
 *   leaves pins, spacers or duplicate triggers behind.
 */
// A module body runs once, so this registers the plugin exactly once.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/** Debounce time for refreshes caused by layout changes. */
const REFRESH_DEBOUNCE_MS = 150;

/**
 * Recalculate every ScrollTrigger's start and end when the page's height
 * changes (content loading above or below a pinned section). Returns a
 * function that stops watching.
 */
export function refreshOnLayoutChange(target: Element = document.body): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastHeight = target.getBoundingClientRect().height;
  const observer = new ResizeObserver(() => {
    const height = target.getBoundingClientRect().height;
    if (Math.abs(height - lastHeight) < 1) {
      return;
    }
    lastHeight = height;
    clearTimeout(timer);
    timer = setTimeout(() => ScrollTrigger.refresh(), REFRESH_DEBOUNCE_MS);
  });
  observer.observe(target);
  return () => {
    observer.disconnect();
    clearTimeout(timer);
  };
}

/** Resolve once every image URL has loaded (or failed, so a missing file never blocks). */
export function preloadImages(urls: string[]): Promise<void> {
  return Promise.all(
    urls.map(
      url =>
        new Promise<void>(resolve => {
          const img = new Image();
          img.onload = img.onerror = () => resolve();
          img.src = url;
          if (img.complete) {
            resolve();
          }
        }),
    ),
  ).then(() => undefined);
}

export { gsap, ScrollTrigger };
