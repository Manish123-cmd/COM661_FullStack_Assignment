import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { Recipe } from '../models/recipe';
import { SITE_URL, SeoService, isoDuration, recipeDescription, recipeJsonLd } from './seo.service';

const recipe: Recipe = {
  recipe_id: 10757,
  name: 'lemon garlic chicken',
  minutes: 135,
  ingredients: ['chicken', 'lemon', 'garlic'],
  steps: ['preheat oven to 180c', 'roast the chicken'],
  tags: [],
  nutrition: {
    calories: 0, total_fat_pdv: 0, sugar_pdv: 0, sodium_pdv: 0,
    protein_pdv: 0, saturated_fat_pdv: 0, carbohydrates_pdv: 0,
  },
  reviews: [
    { review_id: 'a', source: 'food.com', rating: 5, comment: '', date: '' },
    { review_id: 'b', source: 'food.com', rating: 4, comment: '', date: '' },
    { review_id: 'c', source: 'food.com', rating: 0, comment: '', date: '' }, // no rating
  ],
};

describe('SeoService', () => {
  let seo: SeoService;
  let doc: Document;
  const meta = (selector: string) => doc.head.querySelector(`meta[${selector}]`)?.getAttribute('content');

  beforeEach(() => {
    seo = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => seo.removeRecipeJsonLd());

  it('isoDuration formats minutes as ISO 8601', () => {
    expect(isoDuration(45)).toBe('PT45M');
    expect(isoDuration(135)).toBe('PT2H15M');
    expect(isoDuration(120)).toBe('PT2H');
  });

  it('applyPage sets "<Page> | Recipe Finder", canonical and noindex', () => {
    seo.applyPage('Log in', '/login', { noindex: true });
    expect(TestBed.inject(Title).getTitle()).toBe('Log in | Recipe Finder');
    expect(meta('name="robots"')).toBe('noindex');
    expect(meta('property="og:url"')).toBe(`${SITE_URL}/login`);
    expect(doc.head.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe(`${SITE_URL}/login`);

    seo.applyPage('Recipes', '/recipes', {});
    expect(meta('name="robots"')).toBeUndefined();
  });

  it('applyRecipe sets the recipe title, description and JSON-LD', () => {
    seo.applyRecipe(recipe);

    expect(TestBed.inject(Title).getTitle()).toBe('Lemon Garlic Chicken recipe – 135 min | Recipe Finder');
    expect(meta('name="description"')!.length).toBeLessThanOrEqual(155);
    expect(meta('property="og:title"')).toContain('Lemon Garlic Chicken');
    expect(doc.head.querySelector('link[rel="canonical"]')!.getAttribute('href'))
      .toBe(`${SITE_URL}/recipes/10757`);

    const script = doc.getElementById('recipe-jsonld')!;
    const ld = JSON.parse(script.textContent!);
    expect(ld['@type']).toBe('Recipe');
    expect(ld.totalTime).toBe('PT2H15M');
    expect(ld.recipeIngredient).toEqual(['chicken', 'lemon', 'garlic']);
    expect(ld.recipeInstructions[0]).toEqual({ '@type': 'HowToStep', text: 'Preheat oven to 180c' });
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 4.5, ratingCount: 2 });
  });

  it('removes the JSON-LD on the next page', () => {
    seo.applyRecipe(recipe);
    seo.applyPage('Recipes', '/recipes', {});
    expect(doc.getElementById('recipe-jsonld')).toBeNull();
  });

  it('escapes "<" in JSON-LD so database text cannot close the script tag', () => {
    seo.applyRecipe({ ...recipe, name: '</script><script>alert(1)</script>' });
    const text = doc.getElementById('recipe-jsonld')!.textContent!;
    expect(text).not.toContain('</script>');
  });

  it('leaves out aggregateRating when there are no ratings', () => {
    expect(recipeJsonLd({ ...recipe, reviews: [] })['aggregateRating']).toBeUndefined();
  });

  it('cuts long descriptions to at most 155 characters', () => {
    const long = { ...recipe, ingredients: Array.from({ length: 40 }, (_, i) => `ingredient ${i}`) };
    const text = recipeDescription(long);
    expect(text.length).toBeLessThanOrEqual(155);
    expect(text.endsWith('…')).toBe(true);
  });
});
