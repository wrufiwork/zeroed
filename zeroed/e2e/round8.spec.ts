// Repeating bills, receipt photos, and "are you sure?" before log out, leave, remove photo.
import { test, expect, saved, startExpense } from './fixtures';

// A real 8x8 PNG, so the browser can decode and shrink it like a photo.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UaGBFTEMLQkAUtVaAV8W4QQAAAAASUVORK5CYII=', 'base64');

test('RC-1 a monthly bill is chosen from a clear list and shows when it repeats', async ({ demo: page }) => {
  await startExpense(page, 'g-flat', 'Internet bill', '3000');
  await page.getByRole('button', { name: 'Does not repeat' }).click();
  await expect(page.getByRole('dialog').getByText('Rent, bills, internet, subscriptions')).toBeVisible();
  await page.getByRole('dialog').getByText('Every month', { exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Every month' })).toBeVisible();
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText(/^Repeats every month, next on /)).toBeVisible();
  const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Internet bill')!;
  expect(e.repeat).toBe('monthly');
});

test('RC-2 a receipt photo is added, shown on the expense, and opens large', async ({ demo: page }) => {
  await startExpense(page, 'g-flat', 'Groceries with receipt', '1200');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add a receipt photo' }).click();
  await (await chooser).setFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('button', { name: 'Remove' })).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByRole('heading', { name: 'Groceries with receipt' })).toBeVisible();
  await page.getByRole('button', { name: 'Receipt, show large' }).click();
  await expect(page.getByRole('img', { name: 'Receipt, full size' })).toBeVisible();
  await page.getByRole('button', { name: 'Close receipt' }).click();
  await expect(page.getByRole('img', { name: 'Receipt, full size' })).toHaveCount(0);
  const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Groceries with receipt')!;
  expect(e.receiptPath).toMatch(/^data:image\/jpeg;base64,/);
});

test('CF-1 log out asks first; Cancel keeps you signed in', async ({ demo: page }) => {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('Your groups and expenses stay saved.', { exact: false })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/account$/);
  expect((await saved(page)).me).toBeTruthy();
});

test('CF-2 leaving a group asks first', async ({ demo: page }) => {
  await page.goto('/groups/g-flat/settings');
  await page.getByText('Leave group', { exact: true }).click();
  await expect(page.getByRole('dialog').getByText(/stop seeing this group/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/groups\/g-flat\/settings$/);
});

test('CF-3 removing your photo asks first', async ({ demo: page }) => {
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('zeroed:v1')!);
    s.profiles[s.me].avatarUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    localStorage.setItem('zeroed:v1', JSON.stringify(s));
  });
  await page.goto('/photo');
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('dialog').getByText(/see your initials instead/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect((await saved(page)).profiles[(await saved(page)).me!].avatarUrl).toBeTruthy();
});
