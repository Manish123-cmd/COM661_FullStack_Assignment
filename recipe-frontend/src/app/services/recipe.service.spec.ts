import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { API_URL } from '../api.config';
import { RecipeService } from './recipe.service';

describe('RecipeService', () => {
  let service: RecipeService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RecipeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getRecipes defaults to page 1, limit 12 and no filters', () => {
    service.getRecipes().subscribe();
    const req = http.expectOne(r => r.url === `${API_URL}/guest/recipes`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe('page=1&limit=12');
    req.flush({ page: 1, limit: 12, total: 0, recipes: [] });
  });

  it('getRecipes sends trimmed filters and skips empty ones', () => {
    service
      .getRecipes({ ingredient: '  chicken ', tag: '   ', max_minutes: 30, page: 2, limit: 6 })
      .subscribe();
    const req = http.expectOne(r => r.url === `${API_URL}/guest/recipes`);
    const params = req.request.params;
    expect(params.get('ingredient')).toBe('chicken');
    expect(params.has('tag')).toBe(false);
    expect(params.get('max_minutes')).toBe('30');
    expect(params.get('page')).toBe('2');
    expect(params.get('limit')).toBe('6');
    req.flush({ page: 2, limit: 6, total: 0, recipes: [] });
  });

  it('getRecipes sends max_minutes = 0 but not null', () => {
    service.getRecipes({ max_minutes: 0 }).subscribe();
    http.expectOne(r => r.params.get('max_minutes') === '0').flush({});

    service.getRecipes({ max_minutes: null }).subscribe();
    const req = http.expectOne(r => r.url === `${API_URL}/guest/recipes`);
    expect(req.request.params.has('max_minutes')).toBe(false);
    req.flush({});
  });

  it('getRecipe, getReviews and getReview hit the guest endpoints', () => {
    service.getRecipe(42).subscribe();
    service.getReviews(42).subscribe();
    service.getReview(42, 'abc').subscribe();

    for (const url of [
      `${API_URL}/guest/recipes/42`,
      `${API_URL}/guest/recipes/42/reviews`,
      `${API_URL}/guest/recipes/42/reviews/abc`,
    ]) {
      const req = http.expectOne(url);
      expect(req.request.method).toBe('GET');
      req.flush({});
    }
  });
});
