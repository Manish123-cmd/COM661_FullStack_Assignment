import { expect, test } from '@playwright/test';

// A recipe that exists in the dataset, used for the detail and review tests.
const RECIPE_ID = 10757;
const API = process.env['E2E_API_URL'] ?? 'https://com661-fullstack-assignment.onrender.com';

// "Showing 1–12 of 37 recipes" -> 37
async function shownTotal(page: import('@playwright/test').Page): Promise<number> {
  const text = await page.locator('.rl-count').textContent();
  const match = text?.match(/of\s+(\d+)\s+recipes/);
  expect(match, `count text was "${text}"`).not.toBeNull();
  return Number(match![1]);
}

test.describe('browsing (guest)', () => {
  test('home page loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/.+/);
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('/recipes lists recipes', async ({ page }) => {
    await page.goto('/recipes');
    await expect(page.locator('.rl-count')).toBeVisible();
    expect(await shownTotal(page)).toBeGreaterThan(0);
    // Without a search the page shows the photographed recipes as a grid of links.
    const photoLinks = page.getByRole('region', { name: 'Recipes with photos' }).getByRole('link');
    await expect(photoLinks.first()).toBeVisible();
    expect(await photoLinks.count()).toBeGreaterThan(0);
  });

  test('search by ingredient filters the results', async ({ page }) => {
    await page.goto('/recipes');
    await expect(page.locator('.rl-count')).toBeVisible();
    const all = await shownTotal(page);

    await page.getByLabel('Ingredient').fill('chicken');
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page).toHaveURL(/ingredient=chicken/);
    await expect(page.locator('.rl-count')).toBeVisible();
    const filtered = await shownTotal(page);
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(all);
  });

  test('open a recipe detail page', async ({ page }) => {
    await page.goto('/recipes');
    const firstCard = page
      .getByRole('region', { name: 'Recipes with photos' })
      .getByRole('link')
      .first();
    await expect(firstCard).toBeVisible();
    const name = (await firstCard.getByRole('heading').textContent())!.trim();

    await firstCard.click();

    await expect(page).toHaveURL(/\/recipes\/\d+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(name, 'i'));
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Method' })).toBeVisible();
  });

  test('refreshing on a deep link works', async ({ page }) => {
    const response = await page.goto(`/recipes/${RECIPE_ID}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();

    const reload = await page.reload();
    expect(reload?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
  });

  test('a guest is redirected from /admin to /login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fadmin/);
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  });
});

test.describe('account and reviews', () => {
  // One throwaway account per run; the steps depend on each other.
  test.describe.configure({ mode: 'serial', retries: 0 });

  const username = `e2e_${Date.now()}`;
  const password = 'e2e-Passw0rd!';
  const comment = `E2E review ${username}`;
  const edited = `${comment} (edited)`;

  // If a step failed half-way, remove any review this run left on the live site.
  test.afterAll(async ({ playwright }) => {
    const api = await playwright.request.newContext({ baseURL: API });
    try {
      const login = await api.post('/auth/login', { data: { username, password } });
      if (!login.ok()) {
        return; // account was never created
      }
      const { token } = await login.json();
      const { reviews } = await (await api.get(`/guest/recipes/${RECIPE_ID}/reviews`)).json();
      for (const r of reviews as { review_id: string; username?: string }[]) {
        if (r.username === username) {
          await api.delete(`/user/recipes/${RECIPE_ID}/reviews/${r.review_id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      }
    } finally {
      await api.dispose();
    }
  });

  test('register a new account', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'was created' })).toContainText(username);
  });

  test('log in, post, edit and delete a review', async ({ page }) => {
    // Log in and come back to the recipe.
    await page.goto(`/login?returnUrl=%2Frecipes%2F${RECIPE_ID}`);
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${RECIPE_ID}$`));

    // Post.
    const writeBox = page.locator('.card', { has: page.getByRole('heading', { name: 'Write a review' }) });
    await expect(writeBox).toBeVisible();
    await writeBox.getByRole('radio', { name: '4 stars' }).click();
    await writeBox.getByLabel('Comment').fill(comment);
    await writeBox.getByRole('button', { name: 'Post review' }).click();

    const mine = page.locator('app-review-card', { hasText: comment });
    await expect(mine).toBeVisible();
    await expect(mine).toContainText(`by ${username}`);

    // Edit. In edit mode the comment is inside a textarea, so find the card by its Save button.
    await mine.getByRole('button', { name: 'Edit your review' }).click();
    const editing = page.locator('app-review-card', { has: page.getByRole('button', { name: 'Save' }) });
    await expect(editing.getByLabel('Comment')).toHaveValue(comment);
    await editing.getByRole('radio', { name: '5 stars' }).click();
    await editing.getByLabel('Comment').fill(edited);
    await editing.getByRole('button', { name: 'Save' }).click();

    const updated = page.locator('app-review-card', { hasText: edited });
    await expect(updated).toBeVisible();
    await expect(updated.locator('[role="img"]')).toHaveAttribute('aria-label', 'Rated 5 out of 5');

    // Survives a reload, i.e. it was saved by the backend.
    await page.reload();
    await expect(page.locator('app-review-card', { hasText: edited })).toBeVisible();

    // Delete.
    const card = page.locator('app-review-card', { hasText: edited });
    await card.getByRole('button', { name: 'Delete your review' }).click();
    await card.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('app-review-card', { hasText: comment })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
    await expect(page.locator('app-review-card', { hasText: comment })).toHaveCount(0);
  });

  test('a logged-in non-admin is redirected from /admin', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).not.toHaveURL(/\/login/);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/recipes$/);
  });
});
