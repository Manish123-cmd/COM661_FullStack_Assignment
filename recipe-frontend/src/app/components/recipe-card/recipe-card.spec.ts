import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Recipe, Review } from '../../models/recipe';
import { RecipeCard } from './recipe-card';

function review(rating: number): Review {
  return { review_id: `r${rating}`, source: 'food.com', rating, comment: '', date: '2020-01-01' };
}

const recipe: Recipe = {
  recipe_id: 123,
  name: 'lemon garlic chicken',
  minutes: 45,
  ingredients: ['chicken', 'lemon', 'garlic'],
  steps: [],
  tags: [],
  nutrition: {
    calories: 0, total_fat_pdv: 0, sugar_pdv: 0, sodium_pdv: 0,
    protein_pdv: 0, saturated_fat_pdv: 0, carbohydrates_pdv: 0,
  },
  reviews: [review(5), review(4), review(4)],
};

describe('RecipeCard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  function render(r: Recipe): HTMLElement {
    const fixture = TestBed.createComponent(RecipeCard);
    fixture.componentRef.setInput('recipe', r);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('shows the name as a link to the recipe', () => {
    const link = render(recipe).querySelector<HTMLAnchorElement>('.rc-title a')!;
    expect(link.textContent!.trim()).toBe('lemon garlic chicken');
    expect(link.getAttribute('href')).toBe('/recipes/123');
  });

  it('shows the average rating and review count', () => {
    const el = render(recipe);
    expect(el.querySelector('.rf-num')!.textContent!.trim()).toBe('4.3');
    expect(el.textContent).toContain('(3 reviews)');
    expect(el.querySelector('app-star-rating [role="img"]')!.getAttribute('aria-label'))
      .toBe('Rated 4.3 out of 5');
  });

  it('shows "No ratings yet" when there are no reviews', () => {
    const el = render({ ...recipe, reviews: [] });
    expect(el.textContent).toContain('No ratings yet');
    expect(el.querySelector('app-star-rating')).toBeNull();
  });

  it('shows the ingredient count', () => {
    expect(render(recipe).textContent).toContain('3 ingredients');
  });
});
