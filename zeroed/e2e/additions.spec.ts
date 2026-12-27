// Phone numbers, payment app links and currency conversion (parity.md top five, 3 to 5).
// Rates are injected and the rate source and payment sites are blocked, so nothing leaves the machine.
import type { Page } from '@playwright/test';
import { test, expect, saved } from './fixtures';

async function withData(page: Page, patch: (s: Record<string, any>) => void) { // eslint-disable-line @typescript-eslint/no-explicit-any
  await page.evaluate((fn) => {
    const s = JSON.parse(localStorage.getItem('zeroed:v1')!);
    new Function('s', fn)(s);
    localStorage.setItem('zeroed:v1', JSON.stringify(s));
  }, `(${patch.toString()})(s)`);
}

const RATES = `s.rates = { base: 'USD', rates: { USD: 1, PKR: 280, EUR: 0.9 }, fetchedAt: new Date().toISOString() }`;

test.beforeEach(async ({ context }) => {
  await context.route(/open\.er-api\.com|paypal\.me|venmo\.com/, (r) => r.abort());
});

test.describe('Add people by phone', () => {
  test('P-H1 a friend added by phone is stored with the number; a bad number is refused', async ({ demo: page }) => {
    await page.goto('/friends/add');
    await page.getByLabel('Name', { exact: true }).fill('Rafay');
    await page.getByLabel('Email or phone (optional)').fill('12');
    await page.getByRole('button', { name: 'Add friend' }).click();
    await expect(page.getByText('Enter an email, or a phone number with 7 to 15 digits')).toBeVisible();
    await page.getByLabel('Email or phone (optional)').fill('+92 300 1234567');
    await page.getByRole('button', { name: 'Add friend' }).click();
    await expect(page.getByRole('heading', { name: 'Rafay' })).toBeVisible();
    const p = Object.values((await saved(page)).profiles).find((x) => x.name === 'Rafay') as { phone?: string };
    expect(p.phone).toBe('+923001234567');
  });

  test('P-H2 the same number in a new group finds the same person', async ({ demo: page }) => {
    await page.goto('/friends/add');
    await page.getByLabel('Name', { exact: true }).fill('Rafay');
    await page.getByLabel('Email or phone (optional)').fill('+923001234567');
    await page.getByRole('button', { name: 'Add friend' }).click();
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill('Phone group');
    await page.getByLabel('Name', { exact: true }).fill('Rafay K');
    await page.getByLabel('Email or phone (optional)').fill('+92 300 123 4567');
    await page.getByRole('button', { name: 'Add person' }).click();
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('heading', { name: 'Phone group' })).toBeVisible();
    const people = Object.values((await saved(page)).profiles).filter((x) => (x as { phone?: string }).phone === '+923001234567');
    expect(people).toHaveLength(1);
  });
});

test.describe('Payment app links on settle up', () => {
  test('L-H1 my payment details save; a bad PayPal name is refused', async ({ demo: page }) => {
    await page.goto('/account');
    await page.getByLabel('PayPal.me name').fill('ana/../x');
    await page.getByRole('button', { name: 'Save payment details' }).click();
    await expect(page.getByText('PayPal.me name: letters and numbers only')).toBeVisible();
    await page.getByLabel('PayPal.me name').fill('AyeshaPays');
    await page.getByLabel('Other: bank, Raast, JazzCash, Easypaisa').fill('Raast 03001234567');
    await page.getByRole('button', { name: 'Save payment details' }).click();
    await expect(page.getByText('Saved. Friends see these when they settle up with you.')).toBeVisible();
  });

  test('L-H2 paying Omar opens his PayPal.me with the amount, and his other details copy @desktop', async ({ demo: page, context }) => {
    await withData(page, (s) => { s.profiles['p-omar'].payHandles = { paypal: 'OmarF', other: 'Raast 03211234567' }; });
    await page.goto('/settle?friend=p-omar');
    await expect(page.getByText('Pay Omar with')).toBeVisible();
    const [req] = await Promise.all([context.waitForEvent('request', (r) => r.url().includes('paypal.me')), page.getByRole('button', { name: 'PayPal' }).click()]);
    expect(req.url()).toBe('https://paypal.me/OmarF/12250.00PKR');
    expect(page.url()).toContain('/settle'); // opened in a new tab: the payment form stays here
    await expect(page.getByRole('button', { name: 'Save payment' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Raast 03211234567/ })).toBeVisible();
  });

  test('L-N1 no payment buttons when the other person pays me', async ({ demo: page }) => {
    await withData(page, (s) => { s.profiles['p-sara'].payHandles = { paypal: 'SaraA' }; });
    await page.goto('/settle?group=g-flat&with=p-sara'); // Sara owes me
    await expect(page.getByText('Sara paid you')).toBeVisible();
    await expect(page.getByText('Pay Sara with')).toHaveCount(0);
  });
});

test.describe('Currency conversion', () => {
  test('C-H1 a USD 20 expense in Flat 4B converts to Rs 5,600 with the rate in the notes @desktop', async ({ demo: page }) => {
    await withData(page, new Function('s', RATES) as (s: Record<string, unknown>) => void);
    await page.goto('/expense/new?group=g-flat');
    await page.getByLabel('Description').fill('Dinner abroad');
    await page.getByRole('button', { name: 'Currency PKR, change' }).click();
    await page.getByRole('button', { name: /^USD/ }).click();
    await page.getByLabel('Amount in USD').fill('20');
    await page.getByRole('switch', { name: 'Convert to PKR' }).click();
    await expect(page.getByText('Rs 5,600.00 · 1 USD = 280.00 PKR')).toBeVisible();
    await expect(page.getByText('Rates by exchangerate-api.com')).toBeVisible();
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'Dinner abroad' })).toBeVisible();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Dinner abroad') as unknown as { cost: number; currency: string; notes: string };
    expect(e.currency).toBe('PKR');
    expect(e.cost).toBe(560000);
    expect(e.notes).toContain('Paid $ 20.00, converted at 1 USD = 280.00 PKR');
  });

  test('C-H2 left off, the expense stays in USD', async ({ demo: page }) => {
    await page.goto('/expense/new?group=g-flat');
    await page.getByLabel('Description').fill('Kept in dollars');
    await page.getByRole('button', { name: 'Currency PKR, change' }).click();
    await page.getByRole('button', { name: /^USD/ }).click();
    await page.getByLabel('Amount in USD').fill('20');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'Kept in dollars' })).toBeVisible();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Kept in dollars') as unknown as { cost: number; currency: string };
    expect([e.currency, e.cost]).toEqual(['USD', 2000]);
  });

  test('C-H3 Sara pays EUR 10 against a rupee balance: recorded as Rs 3,111.11', async ({ demo: page }) => {
    await withData(page, new Function('s', RATES) as (s: Record<string, unknown>) => void);
    await page.goto('/settle?group=g-flat&with=p-sara');
    await page.getByRole('button', { name: 'Currency PKR, change' }).click();
    await page.getByRole('button', { name: /^EUR/ }).click();
    await page.getByLabel('Amount in EUR').fill('10');
    await expect(page.getByText(/Counts as Rs 3,111\.11/)).toBeVisible();
    await page.getByRole('button', { name: 'Save payment' }).click();
    const pay = Object.values((await saved(page)).expenses).find((x) => x.isPayment && x.description.includes('paid € 10.00'))!;
    expect([pay.cost, (pay as unknown as { currency: string }).currency]).toEqual([311111, 'PKR']);
  });
});
