// Home is where the app opens; photos open large; the contact line has no promise of days.
import { test, expect } from './fixtures';

test('HM-1 the app opens on Home with people and groups, and Back from a tab returns there', async ({ demo: page }) => {
  await expect(page.getByRole('heading', { name: 'Hi Ayesha' })).toBeVisible();
  await expect(page.getByText('People', { exact: true })).toBeVisible();
  await expect(page.getByText('Groups', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Flat 4B').first()).toBeVisible();
  await expect(page.getByText('Omar').first()).toBeVisible();
  await page.getByRole('link', { name: 'Groups' }).click();
  await expect(page).toHaveURL(/\/groups$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
});

test('HM-2 a friend\'s photo opens large when tapped, and closes', async ({ demo: page }) => {
  const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await page.evaluate((uri) => {
    const s = JSON.parse(localStorage.getItem('zeroed:v1')!);
    s.profiles['p-omar'].avatarUrl = uri;
    localStorage.setItem('zeroed:v1', JSON.stringify(s));
  }, dot);
  await page.goto('/friends/p-omar');
  await page.getByRole('button', { name: /show photo large$/ }).click();
  await expect(page.getByRole('img', { name: /'s photo$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close photo' }).click();
  await expect(page.getByRole('img', { name: /'s photo$/ })).toHaveCount(0);
});

test('HM-3 the terms contact line gives the email without a number of days', async ({ page }) => {
  await page.goto('/terms');
  await expect(page.getByText('Email wrufi.work@gmail.com.').first()).toBeVisible();
  await expect(page.getByText(/reply within/)).toHaveCount(0);
});

test('HM-4 a small Home button on the main tabs brings you back to Home', async ({ demo: page }) => {
  for (const tab of ['/groups', '/friends', '/activity', '/account']) {
    await page.goto(tab);
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(page, tab).toHaveURL(/\/home$/);
  }
  await expect(page.getByRole('button', { name: 'Home', exact: true })).toHaveCount(0); // not on Home itself
});
