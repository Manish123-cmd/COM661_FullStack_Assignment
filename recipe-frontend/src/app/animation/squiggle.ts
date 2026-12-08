const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Draw a hand-drawn yellow squiggle under a key word of a heading. The SVG is
 * added to the heading itself, not inside the split lines, so the line masks
 * never clip it. Sized in px from the word's box (call again after a re-split).
 * Measure before animating the word's letters or lines away.
 * Returns the path, for DrawSVG to draw in.
 */
export function addSquiggle(host: HTMLElement, word: Element | Element[]): SVGPathElement {
  removeSquiggle(host);
  if (getComputedStyle(host).position === 'static') {
    host.style.position = 'relative';
  }
  const h = host.getBoundingClientRect();
  const w = unionRect(Array.isArray(word) ? word : [word]);
  const em = parseFloat(getComputedStyle(host).fontSize);

  const width = w.width;
  const height = em * 0.2;
  const amp = height * 0.3;
  const mid = height / 2;
  const half = Math.max(em * 0.36, 10);           // half a wave
  const waves = Math.max(2, Math.round(width / half));
  const step = (width - height) / waves;
  let d = `M ${height / 2} ${mid}`;
  for (let i = 0; i < waves; i++) {
    const x = height / 2 + step * i;
    d += ` Q ${x + step / 2} ${i % 2 ? mid + amp * 2 : mid - amp * 2} ${x + step} ${mid}`;
  }

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'rf-squiggle');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.left = `${w.left - h.left}px`;
  svg.style.top = `${w.bottom - h.top - em * 0.12}px`;
  svg.style.width = `${width}px`;
  svg.style.height = `${height}px`;

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke-width', String(Math.max(3, em * 0.055)));
  svg.appendChild(path);
  host.appendChild(svg);
  return path;
}

/**
 * Where a word sits among a heading's letters (spaces not counted), so it can
 * be found again in SplitText's chars once its own element has been split up.
 */
export function charSpan(host: HTMLElement, word: Element): { start: number; length: number } {
  const before = document.createRange();
  before.setStart(host, 0);
  before.setEndBefore(word);
  const count = (s: string) => s.replace(/\s/g, '').length;
  return { start: count(before.toString()), length: count(word.textContent ?? '') };
}

function unionRect(els: Element[]): DOMRect {
  const rects = els.map(e => e.getBoundingClientRect());
  const left = Math.min(...rects.map(r => r.left));
  const top = Math.min(...rects.map(r => r.top));
  const right = Math.max(...rects.map(r => r.right));
  const bottom = Math.max(...rects.map(r => r.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

export function removeSquiggle(host: HTMLElement): void {
  host.querySelector(':scope > .rf-squiggle')?.remove();
}
