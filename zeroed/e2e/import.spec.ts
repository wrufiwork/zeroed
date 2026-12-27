// Splitwise import, every currency, and the invite button (round 3 of his phone feedback).
import { test, expect } from './fixtures';

// A small made-up Splitwise export: the demo user is "Ayesha Khan".
const CSV = [
  'Date,Description,Category,Cost,Currency,Ayesha Khan,Omar Raza,Sara Ali', '',
  '2026-01-01,Pizza,Dining out,900.00,PKR,-300.00,600.00,-300.00',
  '2026-01-02,"Tea, paratha",Dining out,300.00,PKR,200.00,-100.00,-100.00',
  '2026-01-03,Omar R. paid Ayesha K.,Payment,100.00,PKR,-100.00,100.00,0.00',
  '2026-01-04,Petrol,Gas/fuel,1000.00,PKR,-500.00,0.00,500.00', '',
  '2026-10-11,Total balance, , ,PKR,-700.00,600.00,100.00', '',
].join('\n');

test('IM-1 a Splitwise export becomes a group with the same balances', async ({ demo: page }) => {
  await page.goto('/account');
  await page.getByText('Import from Splitwise').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose the Splitwise file' }).click();
  await (await chooser).setFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await expect(page.getByText('3 expenses and 1 payments, 2026-01-01 to 2026-01-04')).toBeVisible();
  await expect(page.getByText('This is you')).toBeVisible(); // matched "Ayesha Khan" by name
  await page.getByLabel('Name of the new group').fill('Old Splitwise group');
  await page.getByRole('button', { name: 'Import 4 expenses' }).click();
  await expect(page.getByText('4 expenses and payments imported')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Every balance matches your Splitwise file exactly.')).toBeVisible();
  await page.getByRole('button', { name: 'Open the group' }).click();
  await expect(page.getByText('Old Splitwise group')).toBeVisible();
  await expect(page.getByText('You owe Rs 700.00')).toBeVisible();
  await expect(page.getByText('Tea, paratha')).toBeVisible();
  await page.goto('/activity');
  await expect(page.getByText(/imported 4 expenses from Splitwise/)).toBeVisible();
});

test('IM-2 a file that is not a Splitwise export is refused with a reason', async ({ demo: page }) => {
  await page.goto('/import');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose the Splitwise file' }).click();
  await (await chooser).setFiles({ name: 'notes.csv', mimeType: 'text/csv', buffer: Buffer.from('name,amount\nx,1\n') });
  await expect(page.getByText(/does not look like a Splitwise export/)).toBeVisible();
});

test('CU-1 every currency can be picked, found by name', async ({ demo: page }) => {
  await page.goto('/groups/new');
  await page.getByText('Currency', { exact: false }).first().click();
  await expect(page.getByLabel(/Search 1\d\d currencies/)).toBeVisible();
  await page.getByLabel(/Search 1\d\d currencies/).fill('dong');
  await expect(page.getByText('VND  ₫')).toBeVisible();
  await page.getByLabel(/Search 1\d\d currencies/).fill('riyal');
  await expect(page.getByText('SAR  SAR')).toBeVisible();
  await expect(page.getByText('QAR  QAR')).toBeVisible();
});

test('IN-1 the group page has an invite button that copies a working link', async ({ demo: page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/groups');
  await page.getByText('Flat 4B').first().click();
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(page.getByText(/Invite link copied/)).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/^https:\/\/zeroed-gamma\.vercel\.app\/join\/[a-z0-9]+$/);
});

test('DL-1 the download page offers zeroed.apk and a QR code', async ({ page }) => {
  await page.goto('/download');
  await expect(page.getByRole('heading', { name: 'zeroed for Android' })).toBeVisible();
  await expect(page.getByLabel('QR code for https://zeroed-gamma.vercel.app/download')).toBeVisible();
  // Answer like the live site does (vercel.json): a file download named zeroed.apk.
  await page.route('**/zeroed.apk', (r) => r.fulfill({ status: 200, body: 'apk', headers: {
    'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename="zeroed.apk"' } }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download zeroed.apk' }).click();
  expect((await download).suggestedFilename()).toBe('zeroed.apk');
});
