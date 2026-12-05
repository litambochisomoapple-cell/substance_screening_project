// One test group per dashboard module that is not covered by the screening flow.
import { expect, test } from '@playwright/test';
import { apiToken, login } from './helpers';

// A dedicated low-privilege account used to check role-based access.
const OFFICER = { email: 'e2e.officer@dec.test', password: 'E2eOfficer#2026', service_number: 'E2E-OFF-01' };

async function ensureOfficer(request) {
  const token = await apiToken(request);
  const headers = { Authorization: `Bearer ${token}` };
  const users = await (await request.get('/api/users', { headers })).json();
  const existing = users.find((u) => u.email === OFFICER.email);
  if (existing) {
    // reset to a known state in case a previous run changed it
    await request.patch(`/api/users/${existing.id}`, { headers, data: { role: 'officer', is_active: true, password: OFFICER.password } });
  } else {
    const res = await request.post('/api/users', {
      headers,
      data: { ...OFFICER, full_name: 'E2E Test Officer', role: 'officer', station_id: 3 },
    });
    expect(res.status(), await res.text()).toBe(201);
  }
}

test.describe('Devices module', () => {
  test('lists devices with live status and opens the edit form', async ({ page }) => {
    await login(page);
    await page.goto('/devices');
    await expect(page.getByRole('columnheader', { name: 'Battery' })).toBeVisible();
    const row = page.getByRole('row').filter({ hasText: 'E2E-DEVICE' });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit E2E-DEVICE' })).toBeVisible();
    await page.getByRole('dialog').getByLabel('Name').fill('Playwright test device');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Device updated')).toBeVisible();
  });

  test('a new device key is shown once in a dialog', async ({ page }) => {
    await login(page);
    await page.goto('/devices');
    const row = page.getByRole('row').filter({ hasText: 'E2E-DEVICE' });
    await row.getByRole('button', { name: 'New key' }).click();
    const dialog = page.getByRole('dialog', { name: /Device key for E2E-DEVICE/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/^[0-9a-f]{48}$/)).toBeVisible(); // 24 random bytes as hex
    await dialog.getByRole('button', { name: 'I have saved it' }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('Users module and role-based access', () => {
  test.beforeAll(async ({ request }) => { await ensureOfficer(request); });

  test('admin sees the officer in the user list', async ({ page }) => {
    await login(page);
    await page.goto('/users');
    const row = page.getByRole('row').filter({ hasText: OFFICER.email });
    await expect(row).toBeVisible();
    await expect(row.getByText('Officer', { exact: true })).toBeVisible();
  });

  test('user form validates the password length', async ({ page }) => {
    await login(page);
    await page.goto('/users');
    await page.getByRole('button', { name: 'Add user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add user' });
    await dialog.getByLabel('Service number').fill('E2E-TMP');
    await dialog.getByLabel('Email').fill('tmp@dec.test');
    await dialog.getByLabel('Full name').fill('Temp');
    await dialog.getByLabel('Password').fill('short');
    await dialog.getByRole('button', { name: 'Create user' }).click();
    // browser-side minLength stops the submit; the dialog stays open
    await expect(dialog).toBeVisible();
    expect(await dialog.getByLabel('Password').evaluate((el) => el.validity.tooShort)).toBeTruthy();
  });

  test('an officer only sees officer pages, and admin pages are blocked', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(OFFICER.email);
    await page.getByLabel('Password').fill(OFFICER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();

    const nav = page.getByRole('navigation');
    await expect(nav.getByRole('link', { name: 'Live Screening' })).toBeVisible();
    for (const hidden of ['Users', 'Audit Log', 'Devices', 'Evidence', 'Model Performance']) {
      await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
    }
    await page.goto('/users');
    await expect(page.getByText('You do not have access to this page')).toBeVisible();
  });

  test('the API also refuses admin endpoints for an officer', async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: { email: OFFICER.email, password: OFFICER.password } });
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}` };
    expect((await request.get('/api/users', { headers })).status()).toBe(403);
    expect((await request.get('/api/audit-logs', { headers })).status()).toBe(403);
    expect((await request.post('/api/devices', { headers, data: { device_uid: 'NOPE' } })).status()).toBe(403);
  });
});

test.describe('Evidence module', () => {
  test('choosing a completed inspection shows its chain and verifies it', async ({ page }) => {
    await login(page);
    await page.goto('/evidence');
    await page.getByPlaceholder('Search reference…').fill('INS-');
    await page.locator('main ul li button').first().click();
    await expect(page.getByRole('heading', { name: 'Chain of custody' })).toBeVisible();
    await page.getByRole('button', { name: 'Verify integrity' }).click();
    await expect(page.getByText(/Chain intact|Tampering detected/)).toBeVisible();
  });
});

test.describe('Map module', () => {
  test('draws station and inspection markers and toggles a layer', async ({ page }) => {
    await login(page);
    await page.goto('/map');
    await expect(page.locator('.leaflet-container')).toBeVisible();
    const markers = page.locator('path.leaflet-interactive');
    await expect(markers.first()).toBeVisible();
    const before = await markers.count();
    expect(before).toBeGreaterThan(5);
    await page.getByRole('button', { name: 'Station' }).click(); // hide the 5 stations
    await expect.poll(() => markers.count()).toBe(before - 5);
  });
});

test.describe('Account module', () => {
  test('wrong current password is rejected and the password is not changed', async ({ page }) => {
    await login(page);
    await page.goto('/account');
    await page.getByLabel('Current password').fill('not-my-password');
    await page.getByLabel(/^New password/).fill('SomethingNew123');
    await page.getByLabel('Confirm new password').fill('SomethingNew123');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Current password is incorrect')).toBeVisible();
  });

  test('mismatched confirmation is caught before sending', async ({ page }) => {
    await login(page);
    await page.goto('/account');
    await page.getByLabel(/^New password/).fill('SomethingNew123');
    await page.getByLabel('Confirm new password').fill('Different123');
    await expect(page.getByText('The passwords do not match.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change password' })).toBeDisabled();
  });
});

test.describe('Audit module', () => {
  test('recent sign-ins appear in the audit log', async ({ page }) => {
    await login(page);
    await page.goto('/audit');
    await expect(page.getByRole('cell', { name: 'LOGIN' }).first()).toBeVisible();
  });
});
