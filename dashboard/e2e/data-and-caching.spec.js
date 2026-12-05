import { expect, test } from '@playwright/test';
import { apiToken, login } from './helpers';

test('inspection filters are kept in the URL and narrow the table', async ({ page }) => {
  await login(page);
  await page.goto('/inspections');
  await page.getByLabel('Verdict').selectOption('suspicious');
  await expect(page).toHaveURL(/label=suspicious/);

  const verdictCells = page.locator('tbody tr td:nth-child(7)');
  await expect(verdictCells.first()).toContainText('Suspicious');
  const texts = await verdictCells.allInnerTexts();
  expect(texts.every((t) => t.includes('Suspicious'))).toBeTruthy();

  // Reloading keeps the filter (it lives in the URL).
  await page.reload();
  await expect(page.getByLabel('Verdict')).toHaveValue('suspicious');
});

test('clicking a row opens the record; going back is served from the cache', async ({ page }) => {
  await login(page);
  await page.goto('/inspections');
  await expect(page.locator('tbody tr').first()).toBeVisible();

  await page.locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/inspections\/\d+$/);
  await expect(page.getByText('Chain of custody')).toBeVisible();

  // Count list requests made after going back: cached data should render with no new fetch.
  const listRequests = [];
  page.on('request', (r) => { if (/\/api\/inspections\?/.test(r.url())) listRequests.push(r.url()); });
  await page.goBack();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(listRequests, 'list was re-downloaded instead of read from cache').toEqual([]);
});

test('hovering a row prefetches its detail, so opening it needs no new request', async ({ page }) => {
  await login(page);
  await page.goto('/inspections');
  const row = page.locator('tbody tr').nth(1);
  await expect(row).toBeVisible();

  const prefetch = page.waitForResponse((r) => /\/api\/inspections\/\d+$/.test(r.url()));
  await row.hover();
  await prefetch;

  const detailRequests = [];
  page.on('request', (r) => { if (/\/api\/inspections\/\d+$/.test(r.url())) detailRequests.push(r.url()); });
  await row.click();
  await expect(page.getByText('Chain of custody')).toBeVisible();
  expect(detailRequests).toEqual([]);
});

test('pages are separate code chunks, downloaded only when needed', async ({ page }) => {
  const scripts = [];
  page.on('response', (r) => { if (r.url().endsWith('.js')) scripts.push(r.url()); });
  await login(page);
  expect(scripts.some((u) => /MapPage-/.test(u)), 'map code loaded before visiting the map').toBeFalsy();

  await page.getByRole('navigation').getByRole('link', { name: 'Map' }).click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  expect(scripts.some((u) => /MapPage-/.test(u))).toBeTruthy();
});

test('server sends cache headers: static assets immutable, stations cacheable', async ({ page, request }) => {
  const assetHeaders = [];
  page.on('response', (r) => { if (/\/assets\/.*\.js$/.test(r.url())) assetHeaders.push(r.headers()['cache-control']); });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  // Only meaningful when the backend serves the production build (not the Vite dev server).
  if (assetHeaders.length && !process.env.BASE_URL?.includes('5173')) {
    expect(assetHeaders[0]).toContain('immutable');
  }

  const token = await apiToken(request);
  const res = await request.get('/api/stations', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.headers()['cache-control']).toContain('max-age=300');
  expect((await res.json()).length).toBeGreaterThanOrEqual(5);
});

test('model performance shows field metrics and the training comparison', async ({ page }) => {
  await login(page);
  await page.goto('/models');
  await expect(page.getByText('Accuracy', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('False-positive rate')).toBeVisible();
  await expect(page.getByText(/Confusion matrix/)).toBeVisible();
  await expect(page.getByText(/Training comparison/)).toBeVisible();
  await expect(page.getByRole('cell', { name: /RandomForest/ })).toBeVisible();
});
