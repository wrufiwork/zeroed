// F07 to F12, plus second-user isolation, two tabs, refresh and keyboard.
import { readFile } from 'node:fs/promises';
import { test, expect, saved, startExpense } from './fixtures';

test.describe('F07 invite link', () => {
  test('F07-H1 a new person joins by link and sees the group', async ({ demo: page }) => {
    const token = (await page.evaluate(() => JSON.parse(localStorage.getItem('zeroed:v1')!).groups['g-flat'].inviteToken)) as string;
    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.goto('/sign-up');
    await page.getByLabel('Your name').fill('Hamza');
    await page.getByLabel('Email').fill('hamza@example.test');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goto(`/join/${token}`);
    await expect(page.getByText('3 people are sharing costs here.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Join group' }).click();
    await expect(page).toHaveURL(/\/groups\/g-flat$/);
    await expect(page.getByRole('heading', { name: 'Flat 4B' })).toBeVisible();
  });

  test('F07-N1 a wrong link says it expired', async ({ demo: page }) => {
    await page.goto('/join/not-a-real-token');
    await expect(page.getByText('This link has expired')).toBeVisible();
  });
});

test.describe('F08 who owes whom', () => {
  test('F08-H1 show the math ends at the balance, simplify keeps totals', async ({ demo: page }) => {
    await page.goto('/groups/g-flat/balances');
    await page.getByRole('button', { name: /Bilal Raza\. Show how/ }).click();
    await expect(page.getByText('Bilal owes you Rs 27,133.33')).toBeVisible();
    await page.keyboard.press('Escape');
    const before = await page.getByText(/gets back|owes$/).count();
    await page.goto('/groups/g-flat/settings');
    await page.getByRole('switch', { name: 'Simplify debts' }).click();
    await page.goto('/groups/g-flat/balances');
    await expect(page.getByText('Who owes whom')).toBeVisible();
    await expect(page.getByText('Rs 56,833.33')).toBeVisible(); // my total in the group is unchanged
    expect(before).toBeGreaterThan(0);
  });
});

test.describe('F09 fix a mistake', () => {
  test('F09-H1 edit keeps history, delete and restore move the balance', async ({ demo: page }) => {
    await page.goto('/expense/e-3'); // Groceries 4,500 paid by Sara
    await page.getByRole('button', { name: 'Edit expense' }).click();
    await page.getByLabel('Amount in PKR').fill('6000');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Rs 6,000.00').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit history (1)' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete expense' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.goto('/groups/g-flat');
    await expect(page.getByText('You are owed Rs 58,333.33')).toBeVisible(); // Sara's groceries no longer count
    await page.goto('/deleted');
    await page.getByRole('button', { name: 'Restore' }).first().click();
    await page.goto('/groups/g-flat');
    await expect(page.getByText('You are owed Rs 56,333.33')).toBeVisible(); // restored at the edited 6,000
  });

  test('F09-N1 an expense that does not exist', async ({ demo: page }) => {
    await page.goto('/expense/nope');
    await expect(page.getByText('This expense is not available')).toBeVisible();
  });
});

test.describe('F10 recurring bills', () => {
  test('F10-H1 a monthly bill from two months ago is copied up to today on open', async ({ demo: page }) => {
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('zeroed:v1')!);
      const d = new Date(); d.setMonth(d.getMonth() - 2);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const n = new Date(d); n.setMonth(n.getMonth() + 1);
      const next = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      Object.assign(s.expenses['e-4'], { description: 'Netflix', date, repeat: 'monthly', seriesId: 's-test', nextRepeatOn: next });
      localStorage.setItem('zeroed:v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('zeroed:v1')!).expenses).filter((e) => (e as { seriesId?: string }).seriesId === 's-test').length >= 3);
    const copies = Object.values((await saved(page)).expenses).filter((e) => (e as { seriesId?: string }).seriesId === 's-test');
    expect(copies.length).toBe(3); // the original and two monthly copies
  });
});

test.describe('F11 comments', () => {
  test('F11-H1 add a comment; empty comments cannot be sent', async ({ demo: page }) => {
    await page.goto('/expense/e-1');
    await expect(page.getByRole('button', { name: 'Send comment' })).toBeDisabled();
    await page.getByLabel('Add a comment').fill('Paid on the 1st as usual');
    await page.getByRole('button', { name: 'Send comment' }).click();
    await expect(page.getByText('Paid on the 1st as usual')).toBeVisible();
  });
});

test.describe('F12 export', () => {
  test('F12-H1 the CSV has a header row and one row per expense @desktop', async ({ demo: page }) => {
    await page.goto('/export?group=g-flat');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download spreadsheet' }).click()]);
    const text = await readFile(await download.path(), 'utf8');
    const lines = text.trim().split('\n');
    expect(lines[0]).toContain('"Date","Description"');
    expect(lines).toHaveLength(6); // header + 5 Flat 4B expenses
    expect(download.suggestedFilename()).toBe('zeroed-flat-4b.csv');
  });
});

test.describe('Security and state', () => {
  test('S-N1 a second user sees nothing of other groups', async ({ demo: page }) => {
    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.goto('/sign-up');
    await page.getByLabel('Your name').fill('Outsider');
    await page.getByLabel('Email').fill('outsider@example.test');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('button', { name: 'Start a group' })).toBeVisible();
    for (const route of ['/groups/g-flat', '/groups/g-flat/balances', '/expense/e-1', '/groups/g-hunza/settings']) {
      await page.goto(route);
      await expect(page.getByText(/is not available/), route).toBeVisible();
    }
    await page.goto('/search');
    await page.getByLabel('Search expenses').fill('Rent');
    await expect(page.getByText('No matches')).toBeVisible();
  });

  test('S-E1 two tabs at once keep both expenses', async ({ demo: page, context }) => {
    test.setTimeout(90_000); // two full pages at once: slow when the machine is busy, not a hang
    // Both tabs are open on the form before either saves, like a real person switching tabs.
    const second = await context.newPage();
    await startExpense(second, 'g-flat', 'From tab two', '200');
    await startExpense(page, 'g-flat', 'From tab one', '100');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'From tab one' })).toBeVisible();
    await second.getByRole('button', { name: 'Save expense' }).click();
    await expect(second.getByRole('heading', { name: 'From tab two' })).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('zeroed:v1') ?? '{}').me);
    const names = Object.values((await saved(page)).expenses).map((e) => e.description);
    expect(names).toContain('From tab one');
    expect(names).toContain('From tab two');
  });

  test('S09-H1 remove a member with no balance, and the simplify switch works', async ({ demo: page }) => {
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill('Removal test');
    await page.getByLabel('Name', { exact: true }).fill('Temp Person');
    await page.getByRole('button', { name: 'Add person' }).click();
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('heading', { name: 'Removal test' })).toBeVisible();
    await page.getByRole('button', { name: 'Group settings' }).click();
    await page.getByRole('switch', { name: 'Simplify debts' }).click();
    await page.getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByText('Temp removed')).toBeVisible();
    const s = await saved(page);
    const g = Object.entries(s.groups).find(([, x]) => x.name === 'Removal test')!;
    expect(g[1].simplifyDebts).toBe(false);
    expect(s.members.filter((m) => m.groupId === g[0] && !m.leftAt)).toHaveLength(1);
  });

  test('S09-N1 a member who still owes cannot be removed', async ({ demo: page }) => {
    await page.goto('/groups/g-flat/settings');
    await page.getByRole('button', { name: 'Remove' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByText('Settle up first: this person still has a balance in the group')).toBeVisible();
  });

  test('S-E2 refresh keeps what was just saved', async ({ demo: page }) => {
    await startExpense(page, 'g-flat', 'Saved then refreshed', '250');
    await page.getByRole('button', { name: 'Save expense' }).click();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Saved then refreshed' })).toBeVisible();
  });

  test('S-E3 keyboard only: open demo and reach Add an expense @desktop', async ({ page }) => {
    await page.goto('/welcome');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'Look around with demo data' }).waitFor(); // Tab before the page is drawn goes nowhere
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Look around with demo data') break;
    }
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/home$/);
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Add an expense') break;
    }
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Add an expense');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/expense\/new/);
  });
});
