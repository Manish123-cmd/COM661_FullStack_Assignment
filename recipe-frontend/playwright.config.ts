import { defineConfig } from '@playwright/test';

// End-to-end tests against the deployed site (Netlify front end, Render backend).
// Override with E2E_BASE_URL=http://localhost:4200 to run them against `npm start`.
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // The Render free tier sleeps; global-setup wakes it, but keep a margin.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: 1,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'https://com661-fullstack-assignment.netlify.app',
    // Uses the installed Microsoft Edge, so no browser download is needed.
    // Set E2E_CHANNEL=chromium after `npx playwright install chromium` to use that instead.
    channel: process.env['E2E_CHANNEL'] ?? 'msedge',
    headless: true,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
