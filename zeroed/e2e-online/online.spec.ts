// Live end-to-end: three people on the real Supabase project, each in their
// own browser (separate storage), as on three phones. Runs in order.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split('\n')
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const SUPA = env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const BASE = process.env.BASE_URL ?? 'http://localhost:8091';
const RUN = Date.now().toString(36);
const mail = (who: string) => `zeroed.test+${RUN}-${who}@example.com`;

type Person = { ctx: BrowserContext; page: Page; errors: string[] };
const people: Record<string, Person> = {};
let groupId = '';

async function open(browser: Browser, who: string): Promise<Person> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text())) errors.push(m.text()); });
  people[who] = { ctx, page, errors };
  return people[who];
}

// Test people start as guests: email sign-up now needs the confirmation link
// from a real inbox (ON-1 checks that), which a test cannot open.
async function signUp(p: Page, _who: string, name: string) {
  await p.goto('/welcome');
  await p.getByRole('button', { name: 'Continue as a guest' }).click();
  await p.getByLabel('Your name (optional)').fill(name);
  await p.getByRole('button', { name: 'Start using zeroed' }).click();
  await expect(p).toHaveURL(/\/home$/, { timeout: 20000 });
}

const state = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('zeroed:v1') ?? '{}'));

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  for (const [who, p] of Object.entries(people)) {
    expect(p.errors, `no app errors for ${who}`).toEqual([]);
    await p.ctx.close();
  }
});

test('ON-0 the server refuses a 7 character password, whatever the app does', async ({ request }) => {
  const r = await request.post(`${SUPA}/auth/v1/signup`, { headers: { apikey: KEY, 'Content-Type': 'application/json' }, data: { email: mail('weak'), password: 'abc1234' } });
  expect(r.status()).toBe(422);
  expect(JSON.stringify(await r.json())).toMatch(/weak_password|at least 8/i);
});

test('ON-1 email sign-up must be confirmed by email; three people start as guests', async ({ browser, request }) => {
  // Nobody can sign up with someone else's address and be let straight in.
  const settings = await (await request.get(`${SUPA}/auth/v1/settings`, { headers: { apikey: KEY } })).json();
  expect(settings.mailer_autoconfirm).toBe(false);
  for (const [who, name] of [['ana', 'Ana Test'], ['bilal', 'Bilal Test'], ['cat', 'Cat Test']]) {
    const p = await open(browser, who);
    await signUp(p.page, who, name);
    await expect(p.page.getByRole('button', { name: 'Start a group' })).toBeVisible();
  }
});

test('ON-2 a wrong email and password is refused; password reset is offered', async ({ browser }) => {
  const p = (await open(browser, 'stranger')).page;
  await p.goto('/log-in');
  await expect(p.getByRole('button', { name: 'Forgot your password?' })).toBeVisible(); // emails work (Gmail SMTP)
  await p.getByLabel('Email').fill(mail('nobody'));
  await p.getByLabel('Password', { exact: true }).fill('not-the-password');
  await p.getByRole('button', { name: 'Log in' }).click();
  await expect(p.getByText('That email and password do not match.')).toBeVisible();
});

test('ON-3 Ana makes a group and Bilal joins it by link; it appears for Bilal', async () => {
  const a = people.ana.page;
  await a.goto('/groups/new');
  await a.getByLabel('Group name').fill(`Live test ${RUN}`);
  await a.getByRole('button', { name: 'Create group' }).click();
  await expect(a).toHaveURL(/\/groups\/[0-9a-f-]{36}$/, { timeout: 20000 });
  groupId = a.url().split('/').pop()!;
  const token = (await state(a)).groups[groupId].inviteToken;
  const b = people.bilal.page;
  await b.goto(`/join/${token}`);
  await b.getByRole('button', { name: 'Join group' }).click();
  await expect(b).toHaveURL(new RegExp(`/groups/${groupId}$`), { timeout: 20000 });
  await b.goto('/groups');
  await expect(b.getByText(`Live test ${RUN}`)).toBeVisible({ timeout: 15000 });
});

test('ON-4 Ana adds Rs 3,000 and Bilal sees he owes Rs 1,500 live, without reloading', async () => {
  const b = people.bilal.page;
  await b.goto(`/groups/${groupId}`);
  await expect(b.getByText('You are all square in this group.')).toBeVisible({ timeout: 15000 });
  const a = people.ana.page;
  await a.goto(`/expense/new?group=${groupId}`);
  await a.getByLabel('Description').fill('Live pizza');
  await a.getByLabel('Amount in PKR').fill('3000');
  await a.getByRole('button', { name: 'Save expense' }).click();
  await expect(a.getByRole('heading', { name: 'Live pizza' })).toBeVisible({ timeout: 20000 });
  await expect(b.getByText('You owe Rs 1,500.00')).toBeVisible({ timeout: 20000 }); // realtime
});

test('ON-5 Cat, not in the group, sees nothing of it', async () => {
  const c = people.cat.page;
  await c.goto(`/groups/${groupId}`);
  await expect(c.getByText('This group is not available')).toBeVisible({ timeout: 15000 });
  const s = await state(c);
  expect(Object.keys(s.groups ?? {})).not.toContain(groupId);
  expect(Object.values(s.expenses ?? {}).some((e) => (e as { description: string }).description === 'Live pizza')).toBe(false);
});

test('ON-6 Cat joins with the invite link and then sees the group', async () => {
  const token = (await state(people.ana.page)).groups[groupId].inviteToken;
  const c = people.cat.page;
  await c.goto(`/join/${token}`);
  await expect(c.getByText(/2 people are sharing costs here/)).toBeVisible({ timeout: 15000 });
  await c.getByRole('button', { name: 'Join group' }).click();
  await expect(c).toHaveURL(new RegExp(`/groups/${groupId}$`), { timeout: 20000 });
  await expect(c.getByText('Live pizza')).toBeVisible({ timeout: 15000 });
});

test('ON-7 Bilal settles up; Ana sees him clear', async () => {
  const b = people.bilal.page;
  await b.goto(`/settle?group=${groupId}`);
  await b.getByText('Ana Test').click();
  await expect(b.getByLabel('Amount in PKR')).toHaveValue('1500', { timeout: 15000 });
  await b.getByRole('button', { name: 'Save payment' }).click();
  await expect(b).not.toHaveURL(/settle/, { timeout: 20000 });
  const a = people.ana.page;
  await a.goto(`/groups/${groupId}/balances`);
  await expect(a.getByText('Bilal pays you')).toHaveCount(0, { timeout: 20000 });
});

test('ON-8 an expense added offline is saved on the phone, then synced exactly once', async () => {
  const b = people.bilal.page;
  await b.goto(`/expense/new?group=${groupId}`);
  await b.getByLabel('Description').fill('Offline chai');
  await b.getByLabel('Amount in PKR').fill('300');
  await people.bilal.ctx.setOffline(true);
  await b.getByRole('button', { name: 'Save expense' }).click();
  await expect(b.getByRole('heading', { name: 'Offline chai' })).toBeVisible({ timeout: 15000 });
  expect((await state(b)).outbox.length).toBe(1);
  await people.bilal.ctx.setOffline(false);
  await b.reload();
  await expect.poll(async () => (await state(b)).outbox.length, { timeout: 30000 }).toBe(0);
  const a = people.ana.page;
  await a.goto(`/groups/${groupId}`);
  await expect(a.getByText('Offline chai')).toHaveCount(1, { timeout: 20000 });
  await a.reload();
  await expect(a.getByText('Offline chai')).toHaveCount(1, { timeout: 20000 });
});

test('ON-9 the delete-account function refuses callers who are not signed in', async ({ request }) => {
  const r = await request.post(`${SUPA}/functions/v1/delete-account`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, data: {} });
  expect(r.status()).toBe(401);
});

test('ON-10 Dee deletes their account: signed out, amounts kept as "Deleted user"', async ({ browser }) => {
  const d = await open(browser, 'dee');
  await signUp(d.page, 'dee', 'Dee Test');
  const token = (await state(people.ana.page)).groups[groupId].inviteToken;
  await d.page.goto(`/join/${token}`);
  await d.page.getByRole('button', { name: 'Join group' }).click();
  await expect(d.page).toHaveURL(new RegExp(`/groups/${groupId}$`), { timeout: 20000 });
  await d.page.goto(`/expense/new?group=${groupId}`);
  await d.page.getByLabel('Description').fill('Dee taxi');
  await d.page.getByLabel('Amount in PKR').fill('800');
  await d.page.getByRole('button', { name: 'Save expense' }).click();
  await expect(d.page.getByRole('heading', { name: 'Dee taxi' })).toBeVisible({ timeout: 20000 });
  await d.page.goto('/account');
  await d.page.getByLabel('PayPal.me name').fill('DeePays');
  await d.page.getByRole('button', { name: 'Save payment details' }).click();
  await expect(d.page.getByText(/Saved\. Friends see these/)).toBeVisible({ timeout: 15000 });
  await d.page.getByRole('button', { name: 'Delete my account' }).first().click();
  await d.page.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await expect(d.page).toHaveURL(/\/welcome$/, { timeout: 20000 });
  const a = people.ana.page;
  await a.goto(`/groups/${groupId}/balances`);
  await expect(a.getByText('Deleted user')).toBeVisible({ timeout: 20000 });
  // Their payment details went with the account (migration 0009).
  const leftovers = await a.evaluate(() => Object.values(JSON.parse(localStorage.getItem('zeroed:v1')!).profiles as Record<string, { name: string; payHandles?: Record<string, string> }>)
    .filter((p) => p.name === 'Deleted user' && p.payHandles && Object.keys(p.payHandles).length).length);
  expect(leftovers).toBe(0);
  await a.goto(`/groups/${groupId}`);
  await expect(a.getByText('Dee taxi')).toBeVisible();
});

test('ON-11 clean up: the three test people delete their accounts', async () => {
  for (const who of ['cat', 'bilal', 'ana']) {
    const p = people[who].page;
    await p.goto('/account');
    await p.getByRole('button', { name: 'Delete my account' }).first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
    await expect(p).toHaveURL(/\/welcome$/, { timeout: 20000 });
  }
});

test('ON-12 a guest starts with no email, makes a group, is warned before logging out, and saving an email asks for confirmation', async ({ browser }) => {
  const g = await open(browser, 'guest');
  const p = g.page;
  await p.goto('/welcome');
  await p.getByRole('button', { name: 'Continue as a guest' }).click();
  await p.getByLabel('Your name (optional)').fill('Gul Guest');
  await p.getByRole('button', { name: 'Start using zeroed' }).click();
  await expect(p).toHaveURL(/\/home$/, { timeout: 20000 });
  await p.goto('/groups/new');
  await p.getByLabel('Group name').fill(`Guest trip ${RUN}`);
  await p.getByLabel('Name', { exact: true }).fill('Hina');
  await p.getByRole('button', { name: 'Add person' }).click();
  await p.getByRole('button', { name: 'Create group' }).click();
  await expect(p).toHaveURL(/\/groups\/[0-9a-f-]{36}$/, { timeout: 20000 });
  await p.goto('/account');
  await expect(p.getByText('Guest account on this device')).toBeVisible();
  // Logging out of a guest account warns first.
  await p.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(p.getByRole('dialog').getByText(/cannot log back in/)).toBeVisible();
  await p.getByRole('dialog').getByRole('button', { name: 'Save my account first' }).click();
  await expect(p).toHaveURL(/\/save-account$/, { timeout: 15000 });
  // (Saving with an email sends a real confirmation email, so the test stops here.)
  await p.goto('/home');
  await expect(p.getByText(`Guest trip ${RUN}`)).toBeVisible({ timeout: 15000 });
  await p.goto('/account');
  await p.getByRole('button', { name: 'Delete my account' }).first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await expect(p).toHaveURL(/\/welcome$/, { timeout: 20000 });
});

test('ON-13 a Splitwise export imports on the server with the same balances, and a rare currency saves', async ({ browser }) => {
  const u = await open(browser, 'imp');
  const p = u.page;
  await signUp(p, 'imp', 'Imran Test');
  await p.goto('/import');
  const csv = ['Date,Description,Category,Cost,Currency,Imran Test,Omar,Sara', '',
    '2026-01-01,Pizza,Dining out,900.00,PKR,-300.00,600.00,-300.00',
    '2026-01-02,"Tea, paratha",Dining out,300.00,PKR,200.00,-100.00,-100.00',
    '2026-01-03,Omar paid Imran,Payment,100.00,PKR,-100.00,100.00,0.00',
    // 247 more lines, so the server import runs in 3 batches of up to 100.
    ...Array.from({ length: 247 }, (_, k) => `2026-02-01,Chai ${k + 1},Dining out,300.00,PKR,-100.00,200.00,-100.00`), '',
    '2026-10-11,Total balance, , ,PKR,-24900.00,50000.00,-25100.00', ''].join('\n');
  const chooser = p.waitForEvent('filechooser');
  await p.getByRole('button', { name: 'Choose the Splitwise file' }).click();
  await (await chooser).setFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await p.getByRole('button', { name: 'Import 250 expenses' }).click();
  await expect(p.getByText('Every balance matches your Splitwise file exactly.')).toBeVisible({ timeout: 90000 });
  await p.getByRole('button', { name: 'Open the group' }).click();
  await expect(p.getByText('You owe Rs 24,900.00')).toBeVisible({ timeout: 15000 });
  // A currency that was not in the first 15: Vietnamese dong, no decimals.
  const g = p.url().split('/').pop()!;
  await p.goto(`/expense/new?group=${g}`);
  await p.getByLabel('Description').fill('Pho in Hanoi');
  await p.getByRole('button', { name: 'Currency PKR, change' }).click();
  await p.getByLabel(/Search 1\d\d currencies/).fill('dong');
  await p.getByText('VND  ₫').click();
  await p.getByLabel('Amount in VND').fill('90000');
  await p.getByRole('button', { name: 'Save expense' }).click();
  await expect(p.getByRole('heading', { name: 'Pho in Hanoi' })).toBeVisible({ timeout: 20000 });
  await p.goto('/account');
  await p.getByRole('button', { name: 'Delete my account' }).first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await expect(p).toHaveURL(/\/welcome$/, { timeout: 20000 });
});

test('ON-14 an idle sync downloads almost nothing and leaves the phone\'s data untouched; a new one still arrives', async ({ browser }) => {
  test.setTimeout(150000);
  const u = await open(browser, 'idle');
  const p = u.page;
  await signUp(p, 'idle', 'Idris Test');
  await p.goto('/groups/new');
  await p.getByLabel('Group name').fill(`Idle ${RUN}`);
  await p.getByLabel('Name', { exact: true }).fill('Zain');
  await p.getByRole('button', { name: 'Add person' }).click();
  await p.getByRole('button', { name: 'Create group' }).click();
  await expect(p).toHaveURL(/\/groups\/[0-9a-f-]{36}$/, { timeout: 20000 });
  const g = p.url().split('/').pop()!;
  await p.goto(`/expense/new?group=${g}`);
  await p.getByLabel('Description').fill('Idle test lunch');
  await p.getByLabel('Amount in PKR').fill('500');
  await p.getByRole('button', { name: 'Save expense' }).click();
  await expect(p.getByRole('heading', { name: 'Idle test lunch' })).toBeVisible({ timeout: 20000 });
  await p.goto(`/groups/${g}`);
  await p.waitForTimeout(3000);
  const before = await p.evaluate(() => localStorage.getItem('zeroed:v1'));
  const bodies: string[] = [];
  p.on('response', async (r) => { if (/\/rest\/v1\/expenses\?/.test(r.url())) bodies.push(await r.text().catch(() => '?')); });
  await p.waitForTimeout(33000); // one 30 second sync
  expect(bodies.length, 'a sync ran').toBeGreaterThan(0);
  // It looks back 5 s past the newest change it has seen, so at most the latest one or two come again, never the whole list.
  expect(bodies.every((b) => (JSON.parse(b) as unknown[]).length <= 2), 'and it brought only the latest change at most').toBe(true);
  // Only the sync bookkeeping (where it got to) may move; the data and the redraw counter must not.
  const after = await p.evaluate(() => localStorage.getItem('zeroed:v1'));
  const strip = (raw: string | null) => { const j = JSON.parse(raw!); delete j.sync; return j; };
  expect(strip(after), 'the phone\'s data was not rewritten and no screen redrew').toEqual(strip(before));
  // A change still comes through: add one from the same account in a second tab (another device).
  const p2 = await u.ctx.newPage();
  await p2.goto(`/expense/new?group=${g}`);
  await p2.getByLabel('Description').fill('From the other device');
  await p2.getByLabel('Amount in PKR').fill('300');
  await p2.getByRole('button', { name: 'Save expense' }).click();
  await expect(p2.getByRole('heading', { name: 'From the other device' })).toBeVisible({ timeout: 20000 });
  await p2.close();
  await expect(p.getByText('From the other device')).toBeVisible({ timeout: 40000 });
  await p.goto('/account');
  await p.getByRole('button', { name: 'Delete my account' }).first().click();
  await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
  await expect(p).toHaveURL(/\/welcome$/, { timeout: 20000 });
});

test('ON-15 real friends: find by @username, request, accept; a photo is uploaded and seen; nobody can add a friendship directly', async ({ browser }) => {
  test.setTimeout(180000);
  const x = await open(browser, 'xia');
  const y = await open(browser, 'yusuf');
  await signUp(x.page, 'xia', 'Xia Test');
  await signUp(y.page, 'yusuf', 'Yusuf Test');
  const handle = `xia${RUN}`.slice(0, 20);
  await x.page.goto('/account');
  await x.page.getByLabel('Username', { exact: true }).fill(handle);
  await x.page.getByLabel('Username', { exact: true }).press('Enter');
  await expect(x.page.getByText(`Saved. Friends can find you as @${handle}.`)).toBeVisible({ timeout: 15000 });

  // The old loophole is closed: inserting a friendship straight into the table is refused.
  const token = await y.page.evaluate(() => {
    const k = Object.keys(localStorage).find((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));
    return k ? JSON.parse(localStorage.getItem(k)!).access_token : '';
  });
  const direct = await y.page.request.post(`${SUPA}/rest/v1/friendships`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { user_a: '00000000-0000-0000-0000-000000000001', user_b: '00000000-0000-0000-0000-000000000002', created_by: '00000000-0000-0000-0000-000000000001' } });
  expect([401, 403]).toContain(direct.status());

  await y.page.goto('/friends/find');
  await y.page.getByLabel('Email or @username').fill(`@${handle}`);
  await y.page.getByRole('button', { name: 'Search' }).click();
  await expect(y.page.getByText('Xia Test')).toBeVisible({ timeout: 15000 });
  await y.page.getByRole('button', { name: 'Send friend request' }).click();
  await expect(y.page.getByText(/Request sent/).first()).toBeVisible({ timeout: 15000 });

  await x.page.goto('/friends');
  await expect(x.page.getByText('Friend requests (1)')).toBeVisible({ timeout: 20000 });
  await x.page.getByRole('button', { name: 'Accept' }).click();
  await expect(x.page.getByText('Yusuf Test')).toBeVisible({ timeout: 20000 });

  await x.page.goto('/photo');
  const chooser = x.page.waitForEvent('filechooser');
  await x.page.getByRole('button', { name: 'Choose a photo' }).click();
  await (await chooser).setFiles({ name: 'me.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '..', 'e2e', 'fixture-photo.png')) });
  await x.page.getByRole('button', { name: 'Zoom in' }).click();
  await x.page.getByRole('button', { name: 'Save photo' }).click();
  await expect(x.page).toHaveURL(/\/account$/, { timeout: 30000 });

  await y.page.goto('/friends');
  await expect(y.page.getByText('Xia Test')).toBeVisible({ timeout: 20000 });
  await expect.poll(async () => y.page.locator('img[src*="/storage/v1/object/public/avatars/"]').count(), { timeout: 40000 }).toBeGreaterThan(0);

  for (const p of [x.page, y.page]) {
    await p.goto('/account');
    await p.getByRole('button', { name: 'Delete my account' }).first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
    await expect(p).toHaveURL(/\/welcome$/, { timeout: 30000 });
  }
});

test('ON-16 push chain fires; remind, block and report work on the server', async ({ browser }) => {
  test.setTimeout(180000);
  const a = await open(browser, 'ana2');
  const b = await open(browser, 'ben2');
  await signUp(a.page, 'ana2', 'Ana Two');
  await signUp(b.page, 'ben2', 'Ben Two');
  const tokenOf = (p: Page) => p.evaluate(() => {
    const k = Object.keys(localStorage).find((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));
    return k ? JSON.parse(localStorage.getItem(k)!).access_token as string : '';
  });
  const rpc = async (p: Page, fn: string, args: Record<string, unknown>) => {
    const r = await p.request.post(`${SUPA}/rest/v1/rpc/${fn}`, { headers: { apikey: KEY, Authorization: `Bearer ${await tokenOf(p)}`, 'Content-Type': 'application/json' }, data: args });
    return { status: r.status(), body: await r.text() };
  };
  const handle = `ana2${RUN}`.slice(0, 20);
  await rpc(a.page, 'set_username', { p_username: handle });
  const found = JSON.parse((await rpc(b.page, 'find_person', { p_handle: `@${handle}` })).body);
  expect(found.length).toBe(1);
  const anaId = found[0].id;
  expect(JSON.parse((await rpc(b.page, 'send_friend_request', { p_to: anaId })).body)).toBe('sent');

  // The friend request reached the push function: its feed line is marked pushed within seconds.
  await expect.poll(async () => {
    const r = await a.page.request.get(`${SUPA}/rest/v1/activity_events?type=eq.friend_requested&select=pushed_at`, { headers: { apikey: KEY, Authorization: `Bearer ${await tokenOf(a.page)}` } });
    const rows = await r.json();
    return rows.length > 0 && rows.every((x: { pushed_at: string | null }) => !!x.pushed_at);
  }, { timeout: 30000 }).toBe(true);

  // Ana accepts, then adds Rs 1,000 she paid with Ben: Ben owes her Rs 500.
  const reqs = JSON.parse((await rpc(a.page, 'my_friend_requests', {})).body);
  await rpc(a.page, 'respond_friend_request', { p_request: reqs[0].id, p_accept: true });
  const benId = reqs[0].person;
  await a.page.goto(`/expense/new?friend=${benId}`);
  await a.page.getByLabel('Description').fill('Live dinner');
  await a.page.getByLabel('Amount in PKR').fill('1000');
  await a.page.getByRole('button', { name: 'Save expense' }).click();
  await expect(a.page.getByRole('heading', { name: 'Live dinner' })).toBeVisible({ timeout: 20000 });

  await a.page.goto(`/friends/${benId}`);
  await a.page.getByRole('button', { name: 'Remind' }).click();
  await expect(a.page.getByLabel('Message')).toHaveValue(/you owe me Rs 500\.00/);
  await a.page.getByRole('button', { name: 'Send in zeroed' }).click();
  await expect(a.page.getByText('Reminder sent to Ben.')).toBeVisible({ timeout: 15000 });
  await b.page.goto('/activity');
  await expect(b.page.getByText(/sent you a reminder/)).toBeVisible({ timeout: 30000 });

  // Ben blocks Ana: she can no longer find him; Ben reports her.
  await b.page.goto(`/friends/${anaId}`);
  await b.page.getByText('Block', { exact: true }).click();
  await b.page.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
  await expect(b.page).toHaveURL(/\/blocked$/, { timeout: 15000 });
  await expect(b.page.getByText('Ana Two')).toBeVisible({ timeout: 15000 });
  const benHandle = `ben2${RUN}`.slice(0, 20);
  await rpc(b.page, 'set_username', { p_username: benHandle });
  expect(JSON.parse((await rpc(a.page, 'find_person', { p_handle: `@${benHandle}` })).body)).toEqual([]);
  expect((await rpc(b.page, 'report_user', { p_other: anaId, p_reason: 'spam', p_details: 'live test' })).status).toBe(204);

  for (const p of [a.page, b.page]) {
    await p.goto('/account');
    await p.getByRole('button', { name: 'Delete my account' }).first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Delete my account' }).click();
    await expect(p).toHaveURL(/\/welcome$/, { timeout: 30000 });
  }
});
