// Every screen: renders, no console errors, accessibility scan, fits the phone.
import { test, expect } from './fixtures';

const SCREENS: [string, string][] = [
  ['S06 groups', '/groups'], ['S07 new group', '/groups/new'], ['S08 group', '/groups/g-flat'], ['S09 settings', '/groups/g-flat/settings'],
  ['S10 balances', '/groups/g-flat/balances'], ['S11 totals', '/groups/g-flat/totals'], ['S12 charts', '/groups/g-hunza/charts'], ['Import', '/import'], ['Download', '/download'], ['Privacy', '/privacy'], ['Terms', '/terms'], ['Delete data', '/delete-data'], ['Licences', '/licenses'],
  ['S13 friends', '/friends'], ['S14 add friend', '/friends/add'], ['S15 friend', '/friends/p-omar'], ['S16 activity', '/activity'],
  ['S17 add expense', '/expense/new?group=g-flat'], ['S20 expense', '/expense/e-2'], ['S21 settle', '/settle?group=g-flat'],
  ['S22 record payment', '/settle?group=g-flat&with=p-sara'], ['S24 search', '/search'], ['S25 account', '/account'],
  ['S26 export', '/export?group=g-flat'], ['S27 deleted', '/deleted'],
];

for (const [name, route] of SCREENS) {
  test(`${name} @desktop`, async ({ demo: page, axe }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await axe(page, name);
    const overflow = await page.evaluate(() => {
      const inScroller = (e: Element) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
      return [...document.querySelectorAll('div,input')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !inScroller(e)).length;
    });
    expect(overflow, 'nothing wider than the screen').toBe(0);
  });
}

for (const [name, route] of [['S01 welcome', '/welcome'], ['S02 sign up', '/sign-up'], ['S03 log in', '/log-in'], ['S04 reset', '/reset']]) {
  test(`${name} @desktop`, async ({ page, axe }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await axe(page, name);
  });
}
