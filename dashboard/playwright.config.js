// Playwright end-to-end tests.
// They run against the REAL stack, so start these first:
//   1. MySQL        2. ML service (port 8000)        3. backend (port 5000)
//   4. npm run build  (the backend serves dashboard/dist)
// Then:  npm run test:e2e        (or BASE_URL=http://localhost:5173 npm run test:e2e for the dev server)
//
// Uses the Microsoft Edge already installed on Windows, so no browser download is needed.
// Note: tests write real rows (inspections, readings, a lab result) to screening_db,
// the same way the simulator does. They reuse one device, "E2E-DEVICE".
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // tests share one database
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:5000',
    channel: process.env.PW_CHANNEL || 'msedge',
    viewport: { width: 1440, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
