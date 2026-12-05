// Shared helpers for the end-to-end tests.
import { expect } from '@playwright/test';

export const ADMIN = {
  email: process.env.E2E_EMAIL || 'admin@dec.test',
  password: process.env.E2E_PASSWORD || 'ChangeMe@123',
};
export const DEVICE_UID = 'E2E-DEVICE';

// Clearly suspicious / clearly normal gas readings (far from the class boundary).
export const SAMPLES = {
  suspicious: { mq2_value: 420, mq135_value: 290, mq138_value: 190, temperature_c: 27, humidity_pct: 55 },
  normal: { mq2_value: 230, mq135_value: 150, mq138_value: 75, temperature_c: 27, humidity_pct: 55 },
};

// Sign in through the real login form.
export async function login(page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
}

export async function apiToken(request) {
  const res = await request.post('/api/auth/login', { data: ADMIN });
  expect(res.ok(), 'admin login through the API').toBeTruthy();
  return (await res.json()).token;
}

// One reusable test device: registered on the first run, key rotated on later runs
// (the plain key is only ever returned once). Any half-finished inspection is cancelled.
export async function ensureDevice(request) {
  const token = await apiToken(request);
  const headers = { Authorization: `Bearer ${token}` };
  const devices = await (await request.get('/api/devices', { headers })).json();
  const existing = devices.find((d) => d.device_uid === DEVICE_UID);

  let key;
  if (existing) {
    if (existing.active_inspection_id) {
      await request.post(`/api/inspections/${existing.active_inspection_id}/cancel`, { headers });
    }
    key = (await (await request.post(`/api/devices/${existing.id}/rotate-key`, { headers })).json()).api_key;
  } else {
    const res = await request.post('/api/devices', { headers, data: { device_uid: DEVICE_UID, name: 'Playwright test device', station_id: 3 } });
    key = (await res.json()).api_key;
  }
  return { uid: DEVICE_UID, key, headers };
}

// Act as the ESP32: post one reading for an inspection.
export async function sendReading(request, device, inspectionId, kind = 'suspicious') {
  const res = await request.post('/api/devices/readings', {
    headers: { 'X-Device-Key': device.key },
    data: {
      device_uid: device.uid,
      inspection_id: inspectionId,
      ...SAMPLES[kind],
      latitude: -16.0333,
      longitude: 28.85,
      battery_level: 88,
      recorded_at: new Date().toISOString(),
    },
  });
  expect(res.status(), await res.text()).toBe(201);
}

// Collects uncaught exceptions and console errors so a test can assert there were none.
export function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`exception: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  return errors;
}
