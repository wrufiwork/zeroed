// Friend page: groups you share, block / unblock, report.
import { test, expect } from './fixtures';

test('FP-1 a friend page lists the groups you share', async ({ demo: page }) => {
  await page.goto('/friends/p-bilal');
  await expect(page.getByText(/^Groups you share \(\d+\)$/)).toBeVisible();
  await expect(page.getByText('Flat 4B').first()).toBeVisible();
  await expect(page.getByText('Manage')).toBeVisible();
});

test('FP-2 blocking hides shared groups; unblocking brings them back', async ({ demo: page }) => {
  await page.goto('/friends/p-bilal');
  await page.getByText('Block', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page).toHaveURL(/\/blocked$/);
  await expect(page.getByText('Bilal Raza')).toBeVisible();
  await page.goto('/groups');
  await expect(page.getByText('Thursday dinners')).toBeVisible();
  await expect(page.getByText('Flat 4B')).toHaveCount(0); // shared with Bilal: hidden
  await page.goto('/blocked');
  await expect(page.getByText('Bilal Raza')).toBeVisible();
  await page.getByRole('button', { name: 'Unblock' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unblock' }).click();
  await expect(page.getByText('Nobody is blocked')).toBeVisible();
  await page.goto('/groups');
  await expect(page.getByText('Flat 4B')).toBeVisible();
});

test('FP-3 a report is sent with a reason', async ({ demo: page }) => {
  await page.goto('/friends/p-omar');
  await page.getByText('Report', { exact: true }).click();
  await page.getByRole('tab', { name: 'Fake account' }).click();
  await page.getByLabel('What happened (optional)').fill('Not a real person');
  await page.getByRole('switch', { name: 'Also block Omar' }).click(); // report only
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Thanks. We will review it.')).toBeVisible();
});

test('CH-3 Roman Urdu words are never shown as hints', async ({ demo: page }) => {
  await page.goto('/expense/new?group=g-flat');
  await expect(page.getByLabel('Description')).toHaveAttribute('placeholder', 'Groceries, dinner, fuel...');
});

test('RM-1 a friend who owes you can be reminded, with an editable message', async ({ demo: page }) => {
  await page.goto('/friends/p-sara');
  await page.getByRole('button', { name: 'Remind' }).click();
  const box = page.getByLabel('Message');
  await expect(box).toHaveValue(/^Hi Sara, a friendly reminder: you owe me Rs [\d,]+\.\d\d on zeroed\. Thanks!$/);
  await box.fill('Sara, chai ka hisaab please!');
  await page.getByRole('button', { name: 'Send in zeroed' }).click();
  await expect(page.getByText('Reminder sent to Sara.')).toBeVisible();
});

test('FC-1 charts for one friend show what you share', async ({ demo: page }) => {
  await page.goto('/friends/p-sara');
  await page.getByRole('button', { name: 'Charts' }).click();
  await expect(page).toHaveURL(/\/friends\/charts\/p-sara$/);
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page.getByText(/^Shared spending, /)).toBeVisible();
  await expect(page.getByText('Paid and share, per person')).toBeVisible();
});
