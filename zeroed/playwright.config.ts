// End-to-end tests against the offline web build with demo data.
//   npm run e2e        (builds with --clear, then runs every spec)
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../replica/e2e-report' }]],
  use: {
    baseURL: 'http://localhost:8090',
    channel: 'chrome', // the Chrome already installed, no browser download
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } }, grep: /@desktop/ },
  ],
  webServer: {
    command: 'node scripts/serve-dist.mjs 8090',
    url: 'http://localhost:8090/welcome',
    reuseExistingServer: true,
  },
});
