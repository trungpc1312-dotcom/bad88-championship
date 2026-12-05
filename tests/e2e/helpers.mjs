// Shared helpers for the BAD88 E2E suite. Always opens the app with ?test (local store, no Firebase).
import { test as base, expect } from '@playwright/test';
import { seedState } from '../../js/seed.js';
import { teamLabel, matchKey } from '../../js/logic.js';

export { expect };
// SHOW_BUGS=1 runs the BUG-T tests as normal tests, to see their real failure messages.
export const SHOW_BUGS = !!process.env.SHOW_BUGS;
export const KEY = 'bad88-test-bad88-2026';
export const LOG_KEY = 'bad88-test-log-bad88-2026';

// `errors` collects page errors and console errors. Font/CDN failures come from the sandbox network.
export const test = base.extend({
  errors: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
    });
    await use(errors);
  },
});

// The fixed bottom tab bar can cover the lower part of the page; Playwright then clicks the tab bar.
// A person would scroll first, so do the same: bring the element to the middle of the screen.
export async function tapEl(locator) {
  await locator.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await locator.click();
}

export async function openApp(page) {
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#mode')).toHaveClass(/demo|off/);
}

export async function tab(page, name) {
  await page.locator(`.tab[data-tab="${name}"]`).click();
  await expect(page.locator(`.tab[data-tab="${name}"]`)).toHaveClass(/active/);
}

export async function noSideScroll(page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(w, 'trang bị cuộn ngang').toBeLessThanOrEqual(1);
}

// Random 17 teams through the UI (Teams tab → "Tạo dữ liệu thử" → XOA).
export async function makeTestData(page) {
  await tab(page, 'teams');
  await page.locator('[data-test-data]').click();
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('17 đội');
}

// Deterministic draw: tNN = list-1 player aNN + list-2 player bNN. A t01-t04, B t05-t08, C t09-t12, D t13-t17.
export function fixedTeams() {
  const sizes = { A: 4, B: 4, C: 4, D: 5 };
  const teams = {};
  let k = 0;
  for (const g of Object.keys(sizes)) {
    for (let i = 1; i <= sizes[g]; i++) {
      k++;
      const n = String(k).padStart(2, '0');
      teams[`t${n}`] = { p1: `a${n}`, p2: `b${n}`, group: g, order: i };
    }
  }
  return teams;
}
export const GROUP_TEAMS = { A: ['t01', 't02', 't03', 't04'], B: ['t05', 't06', 't07', 't08'], C: ['t09', 't10', 't11', 't12'], D: ['t13', 't14', 't15', 't16', 't17'] };
export const groupOf = (id) => Object.keys(GROUP_TEAMS).find((g) => GROUP_TEAMS[g].includes(id));

let clock = Date.UTC(2026, 0, 1, 7, 0, 0); // in the past, so scores entered during a test are the newest
// Stored score format: s1 belongs to the smaller team id. x is team a's score, y is team b's.
export function sc(a, b, x, y) {
  clock += 60000;
  return [matchKey(a, b), a < b ? { s1: x, s2: y, at: clock, by: 'seed' } : { s1: y, s2: x, at: clock, by: 'seed' }];
}

// Every group finished: lower team id always wins, so X1/X2 are the first two ids of each group.
export function allGroupScores() {
  const out = [];
  for (const ids of Object.values(GROUP_TEAMS)) {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push(sc(ids[i], ids[j], 21, 10 + j - i));
  }
  return Object.fromEntries(out);
}

export function buildState(patch = {}) {
  const s = seedState();
  return { ...s, teams: fixedTeams(), scores: {}, rankOverride: {}, ko: {}, ...patch, players: { ...s.players, ...(patch.players || {}) } };
}

export const label = (state, id) => teamLabel(state, id);

// Writes a full state (and optional log) into the test store, then reloads the app.
export async function seed(page, patch = {}, logs = []) {
  const state = buildState(patch);
  await openApp(page);
  await page.evaluate(([k, lk, s, l]) => { localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem(lk, JSON.stringify(l)); }, [KEY, LOG_KEY, state, logs]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#mode')).toHaveClass(/demo|off/);
  return state;
}

export const getState = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
export const getLogs = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), LOG_KEY);

// Opens the group match x vs y (either order on screen) and fills x's score sx, y's score sy.
export async function openGroupMatch(page, x, y) {
  const g = groupOf(x);
  await tab(page, 'groups');
  await page.locator(`.seg [data-group="${g}"]`).click();
  let btn = page.locator(`.match[data-match="${x}|${y}|${g}"]`);
  let flip = false;
  if (!(await btn.count())) { btn = page.locator(`.match[data-match="${y}|${x}|${g}"]`); flip = true; }
  const empty = !(await btn.evaluate((b) => b.classList.contains('done')));
  await tapEl(btn);
  await expect(page.locator('#sheet')).toBeVisible();
  // A new match focuses the first score box 50 ms after opening; wait so typing is not split across boxes.
  if (empty) await expect(page.locator('#sa')).toBeFocused();
  return { btn, flip };
}

export async function enterGroupScore(page, x, y, sx, sy, { by } = {}) {
  const { flip } = await openGroupMatch(page, x, y);
  await page.locator('#sa').fill(String(flip ? sy : sx));
  await page.locator('#sb').fill(String(flip ? sx : sy));
  if (by != null) await page.locator('#by').fill(by);
  await page.locator('#save').click();
  await expect(page.locator('#sheet')).toBeHidden();
}

export async function enterKoScore(page, id, sa, sb) {
  await tab(page, 'bracket');
  await tapEl(page.locator(`.bcard[data-ko="${id}"]`));
  await page.locator('#sa').fill(String(sa));
  await page.locator('#sb').fill(String(sb));
  await page.locator('#save').click();
  await expect(page.locator('#sheet')).toBeHidden();
}

// Standings of the group currently shown, as [{name, played, won, lost, diff, pts}].
export async function readStandings(page) {
  return page.locator('table.st tbody tr').evaluateAll((trs) => trs.map((tr) => {
    const td = [...tr.querySelectorAll('td')].map((x) => x.textContent.trim());
    return { rank: Number(td[0]), name: td[1], played: Number(td[2]), won: Number(td[3]), lost: Number(td[4]), diff: td[5], pts: Number(td[6]) };
  }));
}

// Names in a bracket card: [{name, tmp, win}] for side A and side B.
export async function readBracketCard(page, id) {
  return page.locator(`.bcard[data-ko="${id}"] .bt`).evaluateAll((els) => els.map((el) => {
    const nm = el.querySelector('.nm');
    return { name: nm.textContent.trim(), tmp: nm.classList.contains('tmp'), src: nm.classList.contains('src'), win: el.classList.contains('win'), text: el.textContent.trim() };
  }));
}

// Visible tap targets smaller than 40px (in the open sheet, or on the page when no sheet is open).
export async function smallTargets(page, min = 40) {
  return page.evaluate((min) => {
    const sheet = document.getElementById('sheet');
    const scope = sheet.hidden ? document : sheet.querySelector('.sheet-panel');
    return [...scope.querySelectorAll('button, input, select, a[href]')]
      .filter((e) => !e.disabled && !(sheet.hidden ? sheet.contains(e) : false))
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ e, r }) => r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden')
      .filter(({ r }) => r.width < min - 0.5 || r.height < min - 0.5)
      .map(({ e, r }) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.') || '-'}[${(e.textContent || e.getAttribute('aria-label') || e.id || '').trim().slice(0, 24)}] ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, min);
}

// Text that is clipped (overflow hidden / line-clamp / ellipsis) or runs off the viewport.
export async function clippedText(page) {
  return page.evaluate(() => {
    const sheet = document.getElementById('sheet');
    const scope = sheet.hidden ? document.getElementById('view') : sheet.querySelector('.sheet-panel');
    const vw = window.innerWidth;
    const out = [];
    for (const el of scope.querySelectorAll('*')) {
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!hasText) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const clips = cs.overflow !== 'visible' || cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none';
      const cut = clips && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
      const off = r.right > vw + 1 || r.left < -1;
      if ((cut || off) && el.tagName !== 'INPUT' && el.tagName !== 'SELECT') out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}: "${el.textContent.trim().slice(0, 40)}"${off ? ' (ra ngoài màn hình)' : ' (bị cắt)'}`);
    }
    return out;
  });
}

export async function sheetSideScroll(page) {
  return page.evaluate(() => {
    const p = document.querySelector('#sheet:not([hidden]) .sheet-panel');
    return p ? p.scrollWidth - p.clientWidth : 0;
  });
}
