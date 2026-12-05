import { expect, test } from '@playwright/test';
import { login, trackErrors } from './helpers';

const PAGES = [
  { link: 'Live Screening', heading: 'Live Screening', url: '/live' },
  { link: 'Inspections', heading: 'Inspections', url: '/inspections' },
  { link: 'Alerts', heading: 'Alerts', url: '/alerts' },
  { link: 'Map', heading: 'Map', url: '/map' },
  { link: 'Devices', heading: 'Devices', url: '/devices' },
  { link: 'Evidence', heading: 'Evidence', url: '/evidence' },
  { link: 'Model Performance', heading: 'Model Performance', url: '/models' },
  { link: 'Users', heading: 'Users', url: '/users' },
  { link: 'Audit Log', heading: 'Audit Log', url: '/audit' },
  { link: 'Overview', heading: 'Overview', url: '/' },
];

test('every sidebar page loads through the router without errors', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page);
  const nav = page.getByRole('navigation');

  for (const p of PAGES) {
    await nav.getByRole('link', { name: p.link, exact: false }).first().click();
    await expect(page).toHaveURL(new RegExp(`${p.url}$`));
    await expect(page.getByRole('heading', { level: 1, name: p.heading })).toBeVisible();
    await expect(page.getByText('Loading page…')).toHaveCount(0);
  }
  expect(errors, 'console errors / exceptions while navigating').toEqual([]);
});

test('deep links work after a full reload (SPA fallback)', async ({ page }) => {
  await login(page);
  await page.goto('/models');
  await expect(page.getByRole('heading', { level: 1, name: 'Model Performance' })).toBeVisible();
  await page.goto('/this-page-does-not-exist');
  await expect(page.getByText('Page not found')).toBeVisible();
});

test('the overview shows the four KPI cards and charts', async ({ page }) => {
  await login(page);
  for (const label of ['Inspections today', 'Suspicious today', 'Open alerts', 'Devices online']) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Inspections — last 30 days')).toBeVisible();
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
});

test('the top bar reports live connection and ML service status', async ({ page }) => {
  await login(page);
  await expect(page.getByTitle('Live')).toBeVisible();
  await expect(page.getByTitle('ML service', { exact: true })).toBeVisible();
});
