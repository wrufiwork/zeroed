// Shared setup for every spec:
// - fails on any console error and any 5xx response
// - `demo` gives a fresh browser with demo data, signed in as Ayesha
// - `axe` scans the current screen (WCAG 2.2 A and AA)
// - `state` reads the app's saved data, to assert on what was stored
import { test as base, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export type Saved = {
  me: string | null;
  expenses: Record<string, { description: string; cost: number; deletedAt?: string; clientId: string; groupId: string | null;
    shares: { profileId: string; paid: number; owed: number }[]; isPayment: boolean }>;
  comments: { body: string }[];
  groups: Record<string, { name: string; simplifyDebts: boolean; deletedAt?: string }>;
  members: { groupId: string; profileId: string; leftAt?: string }[];
  profiles: Record<string, { name: string; email?: string; status: string }>;
};

export const test = base.extend<{ errors: string[]; demo: Page; axe: (page: Page, label: string) => Promise<void> }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
    await use(errors);
    expect(errors, 'no console errors or 5xx').toEqual([]);
  }, { auto: true }],

  demo: async ({ page }, use) => {
    await page.goto('/welcome');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'Look around with demo data' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('zeroed:v1') ?? '{}').me);
    await use(page);
  },

  axe: async ({}, use) => {
    await use(async (page, label) => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const bad = r.violations.map((v) => `${label}: ${v.id} (${v.impact}) x${v.nodes.length}: ${v.help}`);
      expect(bad, `accessibility on ${label}`).toEqual([]);
    });
  },
});

export { expect };

export const saved = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem('zeroed:v1') ?? '{}'));

/** Open the add-expense screen for a group and fill description and amount. */
export async function startExpense(page: Page, groupId: string, description: string, amount: string) {
  await page.goto(`/expense/new?group=${groupId}`);
  await page.getByLabel('Description').fill(description);
  await page.getByLabel(/Amount in/).fill(amount);
}
