// Big groups stay quick, custom chart ranges, and the Android app link on the welcome page.
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// 100 made-up expenses of Rs 120 over 24 months (Jan 2024 to Dec 2025), Ayesha paid, split with Omar.
const CSV = ['Date,Description,Category,Cost,Currency,Ayesha Khan,Omar Raza', '',
  ...Array.from({ length: 100 }, (_, k) => `${2024 + Math.floor((k % 24) / 12)}-${String((k % 12) + 1).padStart(2, '0')}-10,Lunch ${k + 1},Dining out,120.00,PKR,60.00,-60.00`),
  ''].join('\n');

async function bigGroup(page: Page) {
  await page.goto('/import');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose the Splitwise file' }).click();
  await (await chooser).setFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByLabel('Name of the new group').fill('Big group');
  await page.getByRole('button', { name: 'Import 100 expenses' }).click();
  await page.getByRole('button', { name: 'Open the group' }).click();
  await expect(page.getByText('You are owed Rs 6,000.00')).toBeVisible();
}

test('BG-1 a group with 100 expenses draws the latest 25, then 60 more each time', async ({ demo: page }) => {
  await bigGroup(page);
  await expect(page.getByText(/^Lunch \d+$/)).toHaveCount(25);
  await page.getByRole('button', { name: 'Show older expenses (75 more)' }).click();
  await expect(page.getByText(/^Lunch \d+$/)).toHaveCount(85);
  await page.getByRole('button', { name: 'Show older expenses (15 more)' }).click();
  await expect(page.getByText(/^Lunch \d+$/)).toHaveCount(100);
  await expect(page.getByRole('button', { name: /Show older expenses/ })).toHaveCount(0);
});

test('CH-1 charts: a custom range of months, and All counts every month even past two years', async ({ demo: page }) => {
  await bigGroup(page);
  await page.getByRole('button', { name: 'Charts' }).click();
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page.getByRole('heading', { name: 'Rs 12,000', exact: true })).toBeVisible(); // all 100, though the range is over 24 months
  await expect(page.getByText('Quarter by quarter')).toBeVisible();
  await page.getByRole('tab', { name: 'Custom' }).click();
  await page.getByRole('button', { name: /^From / }).click();
  await page.getByRole('button', { name: 'Next year' }).click(); // 2024 -> 2025
  await page.getByRole('button', { name: 'Jan 2025', exact: true }).click();
  await page.getByRole('button', { name: /^To / }).click();
  await page.getByRole('button', { name: 'Previous year' }).click(); // to defaults to this month: go back to 2025
  await page.getByRole('button', { name: 'Mar 2025', exact: true }).click();
  await expect(page.getByText('Group spending, Jan 2025 to Mar 2025')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rs 1,440', exact: true })).toBeVisible(); // 12 lunches of Rs 120
  await expect(page.getByText('Month by month')).toBeVisible();
});

test('WL-1 the welcome page links to the Android app download', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Android app' }).click();
  await expect(page).toHaveURL(/\/download$/);
  await expect(page.getByRole('heading', { name: 'zeroed for Android' })).toBeVisible();
});
