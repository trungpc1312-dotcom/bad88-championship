import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// BUG-R14: every value read from the database is escaped before it goes into HTML (ids, order, group,
// scores, sets), and info.mapUrl only accepts http(s). BUG-R24: CSV text cells cannot start a formula.
// Hostile values are written straight into the local test store, as a bad/old client could do in Firestore.

const KEY = 'bad88-test-bad88-2026';
const XSS = '<img src=x onerror=__x=1>';
const HID = 'h"><img src=x onerror=__x=1>'; // hostile team id (no "." so it stays one path segment)

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function noInjection(page, where) {
  const r = await page.evaluate(() => ({
    x: typeof window.__x,
    imgs: document.querySelectorAll('img[src="x"]').length,
    handlers: document.querySelectorAll('[onerror]').length,
  }));
  expect(r, where).toEqual({ x: 'undefined', imgs: 0, handlers: 0 });
}

test('R14/R24: dữ liệu độc hại không chạy thành mã, link bản đồ chỉ http(s), CSV không thành công thức', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator('[data-test-data]').click();
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('17 đội');

  await page.evaluate(({ k, XSS, HID }) => {
    const s = JSON.parse(localStorage.getItem(k));
    // hostile team id + order, in group A
    const t = s.teams.t01;
    delete s.teams.t01;
    s.teams[HID] = { ...t, group: 'A', order: XSS };
    s.players[t.p1].short = '=1+1';
    const other = Object.keys(s.teams).find((id) => id !== HID && s.teams[id].group === 'A');
    const key = HID < other ? `${HID}_${other}` : `${other}_${HID}`;
    s.scores[key] = { s1: XSS, s2: 21, at: Date.now(), by: '@SUM(1)' };
    const t2 = Object.keys(s.teams).find((id) => id !== HID && id !== other);
    s.ko = {
      QF1: { score: { a: XSS, b: 21 } },
      F: { a: HID, b: t2, score: { a: 2, b: 0, sets: [{ a: XSS, b: 3 }, { a: 15, b: 4 }], teamA: HID, teamB: t2, by: '-x' } },
    };
    s.info.mapUrl = 'javascript:__x=1';
    localStorage.setItem(k, JSON.stringify(s));
  }, { k: KEY, XSS, HID });
  await page.reload({ waitUntil: 'domcontentloaded' });

  // Home
  await page.locator('.tab[data-tab="home"]').click();
  await expect(page.locator('.map-link')).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\//);
  await expect(page.locator('#view')).toContainText(XSS); // shown as text
  await noInjection(page, 'home');

  // Groups (all four) + score sheet of the hostile match + rank sheet
  await page.locator('.tab[data-tab="groups"]').click();
  for (const g of ['B', 'C', 'D', 'A']) { await page.locator(`[data-group="${g}"]`).click(); await noInjection(page, `bảng ${g}`); }
  const hm = page.locator('.match[data-match]').filter({ hasText: '=1+1' }).first();
  await hm.click();
  await expect(page.locator('#sheet')).toBeVisible();
  await noInjection(page, 'sheet điểm bảng');
  await page.locator('#sheet [data-close]').last().click();
  await page.locator('[data-rank="A"]').click();
  await noInjection(page, 'sheet thứ hạng');
  await page.locator('#sheet [data-close]').last().click();

  // Bracket + KO sheets
  await page.locator('.tab[data-tab="bracket"]').click();
  await noInjection(page, 'nhánh đấu');
  for (const id of ['QF1', 'F', 'SF1']) {
    await page.locator(`[data-ko="${id}"]`).first().click();
    await expect(page.locator('#sheet')).toBeVisible();
    await noInjection(page, `sheet ${id}`);
    await page.locator('#sheet [data-close]').last().click();
  }

  // Teams + team sheet of the hostile team (data attribute round-trips the id)
  await page.locator('.tab[data-tab="teams"]').click();
  await expect(page.locator('.gbadge').filter({ hasText: '<img' })).toHaveCount(1);
  await noInjection(page, 'đội');
  await page.locator('.team-row').filter({ hasText: '=1+1' }).locator('[data-edit-team]').click();
  await expect(page.locator('#ord')).toHaveValue(XSS);
  await noInjection(page, 'sheet đội');
  await page.locator('#sheet [data-close]').last().click();

  // History + settings, CSV export
  await page.locator('[data-history]').first().click();
  await noInjection(page, 'lịch sử');
  await page.locator('#sheet [data-close]').last().click();
  await page.locator('[data-settings]').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#csv').click()]);
  const csv = readFileSync(await dl.path(), 'utf8');
  expect(csv).toContain(`"'=1+1 – `);
  expect(csv).toContain(`"'@SUM(1)"`);
  expect(csv).toContain(`"'-x"`);
  expect(csv).not.toMatch(/(^|,)"[=+\-@]/m);
  expect(csv).toMatch(/"Bảng A","1",/); // numbers untouched
  await noInjection(page, 'cài đặt');

  expect(errors).toEqual([]);
});
