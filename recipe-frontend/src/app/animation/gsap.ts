import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { Flip } from 'gsap/Flip';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';

/**
 * Shared GSAP setup. Every plugin is registered once, here; components import
 * gsap and the plugins from this file, never from 'gsap' directly.
 *
 * Rules for components that animate:
 * - Only start GSAP in the browser, inside afterNextRender.
 * - Create every tween and trigger inside gsap.matchMedia() and call .revert()
 *   on destroy, so leaving the page and coming back never leaves pins,
 *   spacers or duplicate triggers behind.
 * - Put motion under REDUCED_MOTION_OK, so with reduced motion nothing
 *   animates and content is simply shown.
 * - Animate only transform and opacity.
 */
// A module body runs once, so this registers the plugin exactly once.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin, DrawSVGPlugin, Flip, Draggable, InertiaPlugin);
}

/** Media query for "motion is fine": use as a gsap.matchMedia() condition. */
export const REDUCED_MOTION_OK = '(prefers-reduced-motion: no-preference)';
/** A mouse or trackpad (hover effects, magnetic pulls, cursor follow). */
export const FINE_POINTER = '(hover: hover) and (pointer: fine)';

/** Resolve when web fonts are loaded, so SplitText measures the final lines. */
export function fontsReady(): Promise<void> {
  return (document.fonts?.ready ?? Promise.resolve()).then(() => undefined);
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

export { gsap, ScrollTrigger, SplitText, ScrambleTextPlugin, DrawSVGPlugin, Flip, Draggable, InertiaPlugin };
