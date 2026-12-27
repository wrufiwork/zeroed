// Privacy, terms, data deletion and licences: present, linked, and readable without signing in.
import { test, expect } from './fixtures';

test('LG-1 the welcome page links to the policies, readable signed out', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
  await expect(page.getByText('What we do not collect')).toBeVisible();
  await expect(page.getByText(/zeroed is run by Waleed Ali/)).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByText('Price, payments and refunds')).toBeVisible();
  await expect(page.getByText(/nothing to refund/)).toBeVisible();
  await page.goto('/delete-data');
  await expect(page.getByText('Delete your account in the app')).toBeVisible();
  await expect(page.getByText('If you cannot log in')).toBeVisible();
});

test('LG-2 signing up says what continuing means, with the age', async ({ page }) => {
  await page.goto('/sign-up');
  await expect(page.getByText(/By tapping Create account, you agree to the/)).toBeVisible();
  await expect(page.getByText(/confirm you are 13 or older/)).toBeVisible();
  await page.getByRole('link', { name: 'Terms', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Terms of Service' })).toBeVisible();
});

test('LG-3 Account has the legal pages, and the licences include the font licence', async ({ demo: page }) => {
  await page.goto('/account');
  await expect(page.getByText('About and legal')).toBeVisible();
  await page.getByText('Open-source licences').click();
  await page.getByText('Inter Tight (font)').click();
  await expect(page.getByText(/SIL OPEN FONT LICENSE/i).first()).toBeVisible();
  await page.getByText('react-native', { exact: true }).click();
  await expect(page.getByText(/Permission is hereby granted/).first()).toBeVisible();
});
