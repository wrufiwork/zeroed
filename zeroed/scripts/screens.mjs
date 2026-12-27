// Captures every screen for /replica-diff and reports console errors.
//   npx expo export --platform web && node scripts/serve-dist.mjs 8082   (in another shell)
//   node scripts/screens.mjs [baseUrl]
// Writes ../replica/clone-screens/S07.png (390 wide), S07-wide.png (1440), S07-dark.png.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] ?? 'http://localhost:8082';
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'replica', 'clone-screens');
fs.mkdirSync(out, { recursive: true });
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// [id, route, needs demo sign-in]
const SCREENS = [
  ['S01', '/welcome', false], ['S02', '/sign-up', false], ['S03', '/log-in', false], ['S04', '/reset', false],
  ['S06', '/groups', true], ['S07', '/groups/new', true], ['S08', '/groups/g-flat', true], ['S09', '/groups/g-flat/settings', true],
  ['S10', '/groups/g-flat/balances', true], ['S11', '/groups/g-flat/totals', true], ['S12', '/groups/g-hunza/charts', true],
  ['S13', '/friends', true], ['S14', '/friends/add', true], ['S15', '/friends/p-omar', true], ['S16', '/activity', true],
  ['S17', '/expense/new?group=g-flat', true], ['S20', '/expense/e-2', true], ['S21', '/settle?group=g-flat', true],
  ['S22', '/settle?group=g-flat&with=p-sara', true], ['S23', '/join/none', true], ['S24', '/search', true],
  ['S25', '/account', true], ['S26', '/export?group=g-flat', true], ['S27', '/deleted', true],
  ['S08-empty', '/groups/none', true],
];

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--hide-scrollbars'] });
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));

async function shot(file, route, w, h, dark) {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.goto(base + route, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(out, file), fullPage: false });
}

// Fresh demo data, signed in once (stored by the app in localStorage).
await page.goto(base + '/welcome', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.goto(base + '/welcome', { waitUntil: 'networkidle0' });
for (const [id, route, auth] of SCREENS.filter((x) => !x[2])) await shot(`${id}.png`, route, 390, 844, false);
await page.goto(base + '/welcome', { waitUntil: 'networkidle0' });
const demo = await page.$('[aria-label="Look around with demo data"]');
await demo.click();
await page.waitForFunction(() => location.pathname === '/groups');
await page.waitForFunction(() => !!localStorage.getItem('zeroed:v1') && JSON.parse(localStorage.getItem('zeroed:v1')).me);
for (const [id, route] of SCREENS.filter((x) => x[2])) {
  await shot(`${id}.png`, route, 390, 844, false);
  if (['S06', 'S08', 'S10', 'S17', 'S20'].includes(id)) {
    await shot(`${id}-wide.png`, route, 1440, 900, false);
    await shot(`${id}-dark.png`, route, 390, 844, true);
  }
}
// Horizontal overflow check at phone width on every signed-in screen.
const overflow = [];
await page.setViewport({ width: 390, height: 844 });
for (const [id, route] of SCREENS.filter((x) => x[2])) {
  await page.goto(base + route, { waitUntil: 'networkidle0' });
  const wide = await page.evaluate(() => {
    // Skip things inside a sideways scroller (like the group action row): scrolling there is intended.
    const inScroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
    return [...document.querySelectorAll('div,input')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !inScroller(e)).length;
  });
  if (wide) overflow.push(`${id} (${wide} elements)`);
}
await browser.close();
console.log(`screens: ${fs.readdirSync(out).length} files in replica/clone-screens`);
console.log(`console errors: ${errors.length}`); errors.slice(0, 20).forEach((e) => console.log('  ', e));
console.log(`wider than the phone: ${overflow.length ? overflow.join(', ') : 'none'}`);
