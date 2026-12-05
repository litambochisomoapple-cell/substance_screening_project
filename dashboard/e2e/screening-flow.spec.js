// The full field workflow, end to end, exactly as it would happen at a border post:
// officer starts an inspection -> device streams readings -> model classifies ->
// live alert -> supervisor acknowledges -> lab result -> custody chain verified.
import { expect, test } from '@playwright/test';
import { ensureDevice, login, sendReading } from './helpers';

test.describe.configure({ mode: 'serial' });

let device;
let inspection; // { id, inspection_ref }

test.beforeAll(async ({ request }) => {
  device = await ensureDevice(request);
});

test('officer screens a suspicious item from the Live Screening page', async ({ page, request }) => {
  await login(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Live Screening' }).click();
  await page.getByLabel('Device').selectOption(device.uid);
  await page.getByLabel('Item category').selectOption('cosmetic');
  await page.getByLabel('Description (optional)').fill('Playwright test: body lotion');

  const startResponse = page.waitForResponse((r) => r.url().endsWith('/api/inspections/start'));
  await page.getByRole('button', { name: 'Start inspection' }).click();
  inspection = await (await startResponse).json();
  expect(inspection.inspection_ref).toMatch(/^INS-\d{8}-\d{4}$/);
  await expect(page.getByText(`Inspection #${inspection.id} in progress`)).toBeVisible();

  // The "device" sends 4 readings; they must appear live via Socket.io (no page reload).
  for (let i = 0; i < 4; i += 1) await sendReading(request, device, inspection.id, 'suspicious');
  await expect(page.getByText('4 reading(s) received')).toBeVisible();
  // 3 gas lines drawn (identical test readings make them flat, so check the path data, not visibility)
  await expect(page.locator('path.recharts-line-curve')).toHaveCount(3);
  await expect(page.locator('path.recharts-line-curve').first()).toHaveAttribute('d', /^M/);

  await page.getByRole('button', { name: /Complete/ }).click();
  await expect(page.getByText('SUSPICIOUS', { exact: true })).toBeVisible();
  await expect(page.getByText(/model answered in \d+ ms/)).toBeVisible();
  // Live alert toast pushed over the socket.
  await expect(page.getByText(/Suspicious item! HIGH alert/)).toBeVisible();
});

test('the same device cannot run two inspections at once', async ({ request }) => {
  const start = await request.post('/api/inspections/start', {
    headers: device.headers, data: { device_uid: device.uid, item_category: 'food' },
  });
  const second = await request.post('/api/inspections/start', {
    headers: device.headers, data: { device_uid: device.uid, item_category: 'food' },
  });
  expect(start.status()).toBe(201);
  expect(second.status()).toBe(409);
  // clean up: cancel it so the device is free again
  const { id } = await start.json();
  expect((await request.post(`/api/inspections/${id}/cancel`, { headers: device.headers })).status()).toBe(200);
});

test('supervisor acknowledges the new alert on the Alerts page', async ({ page }) => {
  await login(page);
  await page.goto('/alerts');
  const row = page.getByRole('row').filter({ hasText: inspection.inspection_ref });
  await expect(row).toBeVisible();
  await expect(row.getByText('High')).toBeVisible();
  await row.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(page.getByText(/acknowledged$/).first()).toBeVisible();
  // It leaves the "Open" tab and shows under "Acknowledged".
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Acknowledged', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: inspection.inspection_ref })).toBeVisible();
});

test('lab result, custody entry and hash-chain verification on the inspection record', async ({ page }) => {
  await login(page);
  await page.goto(`/inspections/${inspection.id}`);
  await expect(page.getByRole('heading', { name: inspection.inspection_ref })).toBeVisible();
  await expect(page.getByText('SUSPICIOUS', { exact: true })).toBeVisible();

  // Chain-of-custody entry
  await page.getByLabel('Action').selectOption('sample_collected');
  await page.getByLabel('Notes').fill('Sealed bag E2E-1');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.getByText('Sealed bag E2E-1')).toBeVisible();

  // Lab result (ground truth)
  await page.getByLabel('Outcome').selectOption('positive');
  await page.getByLabel('Lab reference').fill(`E2E-LAB-${inspection.id}`);
  await page.getByRole('button', { name: 'Save lab result' }).click();
  await expect(page.getByText('The field screening agreed with the lab.')).toBeVisible();

  // Integrity: screened -> sample_collected -> lab_result_received = 3 linked records
  await page.getByRole('button', { name: 'Verify integrity' }).click();
  await expect(page.getByText('Chain intact: all 3 records match their SHA-256 hashes.', { exact: false })).toBeVisible();
});

test('the API rejects a reading with a wrong device key', async ({ request }) => {
  const res = await request.post('/api/devices/readings', {
    headers: { 'X-Device-Key': 'not-the-key' },
    data: { device_uid: device.uid, mq2_value: 1 },
  });
  expect(res.status()).toBe(401);
});
