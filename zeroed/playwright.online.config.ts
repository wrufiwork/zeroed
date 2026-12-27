// Live tests: the online build against the real Supabase project in .env.local.
//   npm run e2e:online
//   BASE_URL=https://zeroed-gamma.vercel.app npx playwright test -c playwright.online.config.ts   (the live site)
// Creates test users named zeroed.test+<run>-<who>@example.com in the project.
import { defineConfig } from '@playwright/test';

const BASE = process.env.BASE_URL;

export default defineConfig({
  testDir: './e2e-online',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE ?? 'http://localhost:8091',
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: BASE ? undefined : {
    command: 'node scripts/serve-dist.mjs 8091 dist-online',
    url: 'http://localhost:8091/welcome',
    reuseExistingServer: true,
  },
});
