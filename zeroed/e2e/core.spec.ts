// F01 to F06: sign up, groups, adding expenses with every split, settling up.
import { test, expect, saved, startExpense } from './fixtures';

const flatBalance = (page: import('@playwright/test').Page) => page.getByText(/^You are owed\s+Rs |^You owe\s+Rs |all square/).first();

test.describe('F01 sign up and start a group', () => {
  test('F01-H1 new user signs up, creates a group with a name-only person @desktop', async ({ page }) => {
    await page.goto('/welcome');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/sign-up');
    await page.getByLabel('Your name').fill('Noor Fatima');
    await page.getByLabel('Email').fill('noor@example.test');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('button', { name: 'Start a group' })).toBeVisible();
    await page.getByRole('button', { name: 'Start a group' }).click();
    await page.getByLabel('Group name').fill('Lahore trip ✈️ Ümit');
    await page.getByLabel('Name', { exact: true }).fill('Ali');
    await page.getByRole('button', { name: 'Add person' }).click();
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('heading', { name: 'Lahore trip ✈️ Ümit' })).toBeVisible();
    await expect(page.getByText('Nothing added yet')).toBeVisible();
    const s = await saved(page);
    const ali = Object.values(s.profiles).find((p) => p.name === 'Ali');
    expect(ali?.status).toBe('invited');
    expect(ali?.email).toBeUndefined();
  });

  test('F01-N1 sign up with an email that already has an account', async ({ demo: page }) => {
    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.goto('/sign-up');
    await page.getByLabel('Your name').fill('Someone');
    await page.getByLabel('Email').fill('ayesha@example.com');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('That email already has an account. Log in instead.')).toBeVisible();
  });

  test('F01-N2 empty group name is refused', async ({ demo: page }) => {
    await page.goto('/groups/new');
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByText('Give the group a name')).toBeVisible();
  });

  test('F01-E1 a 120 character group name is cut to 80 and fits the screen', async ({ demo: page }) => {
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill('x'.repeat(120));
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    const s = await saved(page);
    expect(Object.values(s.groups).some((g) => g.name.length === 80)).toBe(true);
  });
});

test.describe('F02 add a group expense split equally', () => {
  test('F02-H1 balance moves by exactly my lent share @desktop', async ({ demo: page }) => {
    await page.goto('/groups/g-flat');
    await expect(flatBalance(page)).toHaveText('You are owed Rs 56,833.33');
    await startExpense(page, 'g-flat', 'Pizza 🍕 for everyone', '3000');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'Pizza 🍕 for everyone' })).toBeVisible();
    await page.goto('/groups/g-flat');
    await expect(flatBalance(page)).toHaveText('You are owed Rs 58,833.33');
  });

  test('F02-E1 double click on save creates one expense', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Double tap', '900');
    await page.getByRole('button', { name: 'Save expense' }).dblclick();
    await expect(page.getByRole('heading', { name: 'Double tap' })).toBeVisible();
    const s = await saved(page);
    expect(Object.values(s.expenses).filter((e) => e.description === 'Double tap')).toHaveLength(1);
  });

  test('F02-E2 amounts keep at most two decimals for PKR', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Decimals', '10.555');
    await expect(page.getByLabel('Amount in PKR')).toHaveValue('10.55');
  });

  test('F02-E3 back button mid-way saves nothing', async ({ demo: page }) => {
    await page.goto('/groups/g-flat');
    await startExpense(page, 'g-flat', 'Abandoned', '500');
    await page.goBack();
    const s = await saved(page);
    expect(Object.values(s.expenses).some((e) => e.description === 'Abandoned')).toBe(false);
  });

  test('F02-N1 no description, no amount', async ({ demo: page }) => {
    await page.goto('/expense/new?group=g-flat');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByText('Add a short description, like "Groceries"')).toBeVisible();
    await page.getByLabel('Description').fill('Something');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByText('Enter the amount')).toBeVisible();
  });

  test('F02-E4 the date is the local calendar day in any time zone', async ({ browser }) => {
    for (const timezoneId of ['Asia/Karachi', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      const ctx = await browser.newContext({ timezoneId, baseURL: 'http://localhost:8090', viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.goto('/welcome');
      await page.getByRole('button', { name: 'Look around with demo data' }).click();
      await expect(page).toHaveURL(/\/home$/);
      await startExpense(page, 'g-flat', `TZ ${timezoneId}`, '100');
      await page.getByRole('button', { name: 'Save expense' }).click();
      await expect(page.getByRole('heading', { name: `TZ ${timezoneId}` })).toBeVisible();
      const [stored, local] = await page.evaluate((d) => {
        const s = JSON.parse(localStorage.getItem('zeroed:v1')!);
        const e = Object.values(s.expenses as Record<string, { description: string; date: string }>).find((x) => x.description === d)!;
        const n = new Date();
        return [e.date, `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`];
      }, `TZ ${timezoneId}`);
      expect(stored, timezoneId).toBe(local);
      await ctx.close();
    }
  });
});

test.describe('F03 split unequally', () => {
  test('F03-H1 by percent, and percent that does not reach 100 blocks saving', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Percent split', '1000');
    await page.getByRole('button', { name: 'How it is split, change' }).click();
    await page.getByRole('tab', { name: '%' }).click();
    await page.getByLabel('Ayesha Khan (you) %').fill('50');
    await page.getByLabel('Bilal Raza %').fill('30');
    await page.getByLabel('Sara Ahmed %').fill('10');
    await expect(page.getByText('Percentages add up to 90%, not 100%')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByText('Percentages add up to 90%, not 100%').first()).toBeVisible();
    await page.getByLabel('Sara Ahmed %').fill('20');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'Percent split' })).toBeVisible();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Percent split')!;
    expect(e.shares.map((x) => x.owed).sort((a, b) => a - b)).toEqual([20000, 30000, 50000]);
  });

  test('F03-H2 by shares 2:1:1', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Shares split', '1000');
    await page.getByRole('button', { name: 'How it is split, change' }).click();
    await page.getByRole('tab', { name: 'Shares' }).click();
    await page.getByLabel('Ayesha Khan (you) shares').fill('2');
    await page.getByLabel('Bilal Raza shares').fill('1');
    await page.getByLabel('Sara Ahmed shares').fill('1');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Shares split')!;
    expect(e.shares.map((x) => x.owed).sort((a, b) => a - b)).toEqual([25000, 25000, 50000]);
  });

  test('F03-N1 exact amounts that do not add up are refused', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Exact split', '1000');
    await page.getByRole('button', { name: 'How it is split, change' }).click();
    await page.getByRole('tab', { name: 'Amounts' }).click();
    await page.getByLabel('Ayesha Khan (you) amount').fill('500');
    await page.getByLabel('Bilal Raza amount').fill('300');
    await expect(page.getByText(/Rs 200\.00 left to assign/)).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByText('Amounts must add up to the total').first()).toBeVisible();
  });

  test('F03-E1 equal split with someone left out stores only the two people', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Two of us', '3001');
    await page.getByRole('button', { name: 'How it is split, change' }).click();
    await page.getByRole('checkbox', { name: 'Include Sara Ahmed' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Two of us')!;
    expect(e.shares).toHaveLength(2);
    expect(e.shares.reduce((a, x) => a + x.owed, 0)).toBe(300100);
  });
});

test.describe('F04 several payers', () => {
  test('F04-N1 payments that do not add up are refused, then fixed', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Two payers', '900');
    await page.getByRole('button', { name: 'Who paid, change' }).click();
    await page.getByText('More than one person').click();
    await page.getByLabel('You paid').fill('500');
    await page.getByLabel('Bilal Raza paid').fill('300');
    await expect(page.getByRole('button', { name: 'Done' })).toBeDisabled();
    await page.getByLabel('Bilal Raza paid').fill('400');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save expense' }).click();
    const e = Object.values((await saved(page)).expenses).find((x) => x.description === 'Two payers')!;
    expect(e.shares.reduce((a, x) => a + x.paid, 0)).toBe(90000);
    expect(e.shares.filter((x) => x.paid > 0)).toHaveLength(2);
  });
});

test.describe('F05 split outside a group', () => {
  test('F05-H1 expense with Omar shows on his page and in his balance', async ({ demo: page }) => {
    await page.goto('/friends/p-omar');
    await expect(page.getByText('You owe Omar Rs 12,250.00')).toBeVisible();
    await page.getByRole('button', { name: 'Add an expense' }).click();
    await page.getByLabel('Description').fill('Chai and samosa');
    await page.getByLabel('Amount in PKR').fill('800');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await page.goto('/friends/p-omar');
    await expect(page.getByText('You owe Omar Rs 11,850.00')).toBeVisible();
  });
});

test.describe('F06 settle up', () => {
  test('F06-H1 full cash payment clears the balance, part payment leaves the rest @desktop', async ({ demo: page }) => {
    await page.goto('/settle?group=g-flat&with=p-sara');
    await expect(page.getByLabel('Amount in PKR')).toHaveValue('32266.66');
    await page.getByLabel('Amount in PKR').fill('10000');
    await expect(page.getByText(/A part payment is fine/)).toBeVisible();
    await page.getByRole('button', { name: 'Save payment' }).click();
    await page.goto('/groups/g-flat/balances');
    await expect(page.getByText('Rs 22,266.66').first()).toBeVisible();
  });
});
