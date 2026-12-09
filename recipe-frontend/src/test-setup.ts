// jsdom has no matchMedia, but GSAP (ScrollTrigger, gsap.matchMedia) calls it
// as soon as it is imported. A stub that never matches is enough for unit tests:
// animations simply do not start.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
