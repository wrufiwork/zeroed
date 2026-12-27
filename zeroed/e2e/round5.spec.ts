// Round 5 (his feedback, 2026-10-12): show password, Roman Urdu categories, expenses without a group,
// usernames and finding friends, profile photo with zoom, and the new colours.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from './fixtures';

test('PW-1 the password can be shown and hidden', async ({ page }) => {
  // Same field on sign-up, log-in and saving a guest account; the demo build has no sign-up password, so check it here.
  await page.goto('/new-password');
  const field = page.getByLabel('New password', { exact: true });
  await field.fill('secret-123');
  await expect(field).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).first().click();
  await expect(field).not.toHaveAttribute('type', 'password'); // shown: a plain text box
  await page.getByRole('button', { name: 'Hide password' }).first().click();
  await expect(field).toHaveAttribute('type', 'password');
});

test('RU-1 the category follows Roman Urdu and English, until one is picked by hand', async ({ demo: page }) => {
  await page.goto('/expense/new?group=g-flat');
  const desc = page.getByLabel('Description');
  for (const [text, cat] of [['khana', 'Food'], ['Rikshaw kiraya', 'Transport'], ['petrol', 'Fuel'], ['bijli ka bill', 'Bills'], ['dawai', 'Health'], ['sabzi', 'Groceries']]) {
    await desc.fill(text);
    await expect(page.getByRole('button', { name: `Category: ${cat}, change` })).toBeVisible();
  }
  await page.getByRole('button', { name: /^Category:/ }).click();
  await page.getByRole('radio', { name: 'Gifts' }).click();
  await desc.fill('khana');
  await expect(page.getByRole('button', { name: 'Category: Gifts, change' })).toBeVisible(); // a hand pick sticks
});

test('NG-1 an expense can be just between friends, without a group', async ({ demo: page }) => {
  await page.goto('/expense/new?group=g-flat');
  await page.getByRole('tab', { name: 'With friends, no group' }).click();
  await expect(page.getByText('No group', { exact: true }).first()).toBeVisible();
});

test('FR-1 a username is saved, and a friend is found by exact email, not by part of a name', async ({ demo: page }) => {
  await page.goto('/account');
  await page.getByLabel('Username', { exact: true }).fill('ayesha_k');
  await page.getByLabel('Username', { exact: true }).press('Enter');
  await expect(page.getByText('Saved. Friends can find you as @ayesha_k.')).toBeVisible();
  await page.goto('/friends/find');
  const box = page.getByLabel('Email or @username');
  await box.fill('maryam');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Nobody with that email or username')).toBeVisible();
  await box.fill('maryam@example.com');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Maryam Iqbal')).toBeVisible();
});

test('PH-1 a profile photo is picked, zoomed and saved, and shows on Account', async ({ demo: page }) => {
  await page.goto('/photo');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo' }).click();
  await (await chooser).setFiles({ name: 'me.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, 'fixture-photo.png')) });
  await expect(page.getByText('Zoom 100%')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByText('Zoom 150%')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.getByText('Zoom 125%')).toBeVisible();
  await page.getByRole('button', { name: 'Save photo' }).click();
  await expect(page).toHaveURL(/\/account$/, { timeout: 15000 });
  const src = await page.getByRole('button', { name: 'Change your photo' }).locator('img').first().getAttribute('src');
  expect(src).toMatch(/^data:image\/jpeg;base64,/);
});

test('CO-1 money colours: you lent is green, you borrowed is orange (not red)', async ({ demo: page }) => {
  await page.goto('/groups/g-flat');
  const lent = page.getByText('you lent').first();
  const borrowed = page.getByText('you borrowed').first();
  expect(await lent.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(21, 128, 61)');
  expect(await borrowed.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(194, 65, 12)');
});

test('CH-2 charts have a Today option that counts only today', async ({ demo: page }) => {
  const todayTotal = async () => {
    await page.goto('/groups/g-flat/charts');
    await page.getByRole('tab', { name: 'Today' }).click();
    await expect(page.getByText('Group spending today')).toBeVisible();
    await expect(page.getByText('Month by month')).toHaveCount(0); // one day needs no month bars
    const t = await page.getByRole('heading', { name: /^Rs / }).first().innerText();
    return Number(t.replace(/[^0-9]/g, ''));
  };
  const before = await todayTotal();
  await page.goto('/expense/new?group=g-flat');
  await page.getByLabel('Description').fill('Tea today');
  await page.getByLabel('Amount in PKR').fill('300');
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByRole('heading', { name: 'Tea today' })).toBeVisible();
  expect(await todayTotal()).toBe(before + 300);
  await expect(page.getByText(/expenses? today$/)).toBeVisible();
});
