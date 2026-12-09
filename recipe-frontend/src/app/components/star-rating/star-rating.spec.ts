import { TestBed } from '@angular/core/testing';

import { StarRating } from './star-rating';

describe('StarRating', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(StarRating);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  describe('display mode', () => {
    it('fills the stars in proportion to the rating', () => {
      const el = render({ rating: 4 });
      const fill = el.querySelector<HTMLElement>('.star-fill')!;
      expect(fill.style.width).toBe('80%');
      expect(el.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Rated 4 out of 5');
    });

    it('rounds the label to one decimal and clamps above 5', () => {
      expect(render({ rating: 4.26 }).querySelector('[role="img"]')!.getAttribute('aria-label'))
        .toBe('Rated 4.3 out of 5');
      expect(render({ rating: 9 }).querySelector<HTMLElement>('.star-fill')!.style.width)
        .toBe('100%');
    });

    it('says "Not rated yet" with no rating', () => {
      const el = render({ rating: null });
      expect(el.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Not rated yet');
      expect(el.querySelector<HTMLElement>('.star-fill')!.style.width).toBe('0%');
    });
  });

  describe('interactive mode', () => {
    it('renders 5 radio stars and fills up to the chosen one', () => {
      const fixture = TestBed.createComponent(StarRating);
      fixture.componentRef.setInput('interactive', true);
      fixture.detectChanges();
      const changes: number[] = [];
      fixture.componentInstance.registerOnChange(v => changes.push(v));

      const buttons = fixture.nativeElement.querySelectorAll('button[role="radio"]');
      expect(buttons.length).toBe(5);

      (buttons[2] as HTMLButtonElement).click();
      fixture.detectChanges();

      const filled = fixture.nativeElement.querySelectorAll('.star-btn span.filled');
      expect(filled.length).toBe(3);
      expect(buttons[2].getAttribute('aria-checked')).toBe('true');
      expect(changes).toEqual([3]);
    });
  });
});
