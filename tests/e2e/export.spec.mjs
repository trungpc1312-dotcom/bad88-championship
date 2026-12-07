// AC19: "Copy kết quả gửi nhóm chat" and "Tải file Excel các trận" match the data.
import fs from 'node:fs';
import { test, expect, seed, tab, sc, label, buildState, GROUP_TEAMS, allGroupScores } from './helpers.mjs';
import { matchKey } from '../../js/logic.js';

// Capture what the app copies/shares instead of touching the real clipboard.
async function captureCopy(page) {
  await page.addInitScript(() => {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__copied = d.text; } });
  });
}

// Independent expected standings for groups where every match is in `scores` (stored format s1 = smaller id).
function expectedRows(state, g) {
  const ids = GROUP_TEAMS[g];
  const r = Object.fromEntries(ids.map((id) => [id, { id, w: 0, l: 0, pf: 0, pa: 0 }]));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const s = state.scores[matchKey(ids[i], ids[j])];
    if (!s) continue;
    const [a, b] = [ids[i], ids[j]].sort();
    r[a].pf += s.s1; r[a].pa += s.s2; r[b].pf += s.s2; r[b].pa += s.s1;
    if (s.s1 > s.s2) { r[a].w++; r[b].l++; } else { r[b].w++; r[a].l++; }
  }
  return Object.values(r);
}
const fmt = (n) => (n > 0 ? `+${n}` : `${n}`);

const KO = {
  QF1: { score: { a: 15, b: 21, at: 1 } }, QF2: { score: { a: 21, b: 12, at: 2 } }, QF3: { score: { a: 21, b: 19, at: 3 } }, QF4: { score: { a: 8, b: 21, at: 4 } },
  SF1: { score: { a: 21, b: 18, at: 5, by: 'Hà' } }, SF2: { score: { a: 5, b: 21, at: 6 } }, F: { score: { a: 21, b: 17, at: 7 } },
};

test('AC19: Copy kết quả đúng với dữ liệu (đang đá vòng bảng)', async ({ page, errors }) => {
  await captureCopy(page);
  const scores = Object.fromEntries([sc('t01', 't02', 21, 15), sc('t03', 't04', 18, 21), sc('t01', 't03', 21, 20), sc('t13', 't14', 21, 7)]);
  const s = await seed(page, { scores });
  await page.locator('[data-settings]').click();
  await page.locator('#copy').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).not.toBeNull();
  const text = await page.evaluate(() => window.__copied);
  const lines = text.split('\n');
  expect(lines[0]).toMatch(/^🏸 BAD88 Championship 2026 · cập nhật \d\d:\d\d$/);
  expect(text).not.toContain('Vô địch');
  expect(text).not.toContain('VÒNG LOẠI TRỰC TIẾP'); // groups not finished, no knockout result yet
  expect(lines).toContain('BẢNG A (3/6 trận)');
  expect(lines).toContain('BẢNG B (0/10 trận)');
  expect(lines).toContain('BẢNG D (1/10 trận)');
  const a = lines.slice(lines.indexOf('BẢNG A (3/6 trận)') + 1, lines.indexOf('BẢNG A (3/6 trận)') + 5);
  // t01 2 wins; t04 1 win; t03 and t02 no win and never met → diff: t03 -4 before t02 -6.
  expect(a).toEqual([
    `1. ${label(s, 't01')}: 2đ, 2T-0B, HS +7`,
    `2. ${label(s, 't04')}: 1đ, 1T-0B, HS +3`,
    `3. ${label(s, 't03')}: 0đ, 0T-2B, HS -4`,
    `4. ${label(s, 't02')}: 0đ, 0T-1B, HS -6`,
  ]);
  expect(lines.at(-1)).toMatch(/^http:\/\/localhost:\d+\/$/);
  expect(errors).toEqual([]);
});

test('AC19: Copy kết quả đúng với dữ liệu (giải đã xong)', async ({ page, errors }) => {
  await captureCopy(page);
  const s = await seed(page, { scores: allGroupScores(), ko: KO });
  await page.locator('[data-settings]').click();
  await page.locator('#copy').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).not.toBeNull();
  const lines = (await page.evaluate(() => window.__copied)).split('\n');
  const L = (id) => label(s, id);
  expect(lines).toContain(`🏆 Vô địch: ${L('t07')}`);
  expect(lines).toContain(`🥈 Á quân: ${L('t02')}`);
  const i = lines.indexOf('VÒNG LOẠI TRỰC TIẾP');
  expect(i).toBeGreaterThan(0);
  expect(lines.slice(i + 1, i + 8)).toEqual([
    `Tứ kết 1: ${L('t01')} 15–21 ${L('t07')}`,
    `Tứ kết 2: ${L('t13')} 21–12 ${L('t06')}`,
    `Tứ kết 3: ${L('t05')} 21–19 ${L('t14')}`,
    `Tứ kết 4: ${L('t10')} 8–21 ${L('t02')}`,
    `Bán kết 1: ${L('t07')} 21–18 ${L('t13')}`,
    `Bán kết 2: ${L('t05')} 5–21 ${L('t02')}`,
    `Chung kết: ${L('t07')} 21–17 ${L('t02')}`,
  ]);
  for (const g of ['A', 'B', 'C', 'D']) {
    const n = GROUP_TEAMS[g].length;
    const h = `BẢNG ${g} (${(n * (n - 1)) / 2}/${(n * (n - 1)) / 2} trận)`;
    expect(lines).toContain(h);
    const rows = expectedRows(s, g).sort((x, y) => y.w - x.w);
    const got = lines.slice(lines.indexOf(h) + 1, lines.indexOf(h) + 1 + n);
    expect(got).toEqual(rows.map((r, k) => `${k + 1}. ${L(r.id)}: ${r.w}đ, ${r.w}T-${r.l}B, HS ${fmt(r.pf - r.pa)}`));
  }
  expect(errors).toEqual([]);
});

// dd/mm/yyyy HH:MM in Asia/Ho_Chi_Minh (the test browser's time zone, playwright.config.mjs).
// Uses the tz database: Vietnam was UTC+8 in 1970, UTC+7 now.
const localStamp = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
};

test('AC19: file Excel (CSV) các trận đúng với dữ liệu', async ({ page, errors }) => {
  const s = await seed(page, { scores: allGroupScores(), ko: KO });
  // One match without a score, one entered by a named person through the UI.
  await page.evaluate(() => {
    const k = 'bad88-test-bad88-2026';
    const st = JSON.parse(localStorage.getItem(k));
    delete st.scores.t16_t17;
    localStorage.setItem(k, JSON.stringify(st));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-settings]').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#csv').click()]);
  expect(dl.suggestedFilename()).toBe('bad88-ket-qua.csv');
  const raw = fs.readFileSync(await dl.path(), 'utf8');
  expect(raw.charCodeAt(0)).toBe(0xfeff); // BOM so Excel reads Vietnamese correctly
  const rows = raw.slice(1).split('\r\n').map((line) => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].replace(/""/g, '"')));
  // Last column: set scores of semi-finals/final (AC20); empty for group matches, quarter-finals and old one-score data.
  expect(rows[0]).toEqual(['Vòng', 'Trận', 'Đội 1', 'Điểm đội 1', 'Điểm đội 2', 'Đội 2', 'Người nhập', 'Giờ nhập', 'Điểm từng set']);
  const body = rows.slice(1);
  expect(body).toHaveLength(29 + 7);
  const byLabel = Object.fromEntries(Object.keys(s.teams).map((id) => [label(s, id), id]));
  let checked = 0;
  for (const [round, no, t1, p1, p2, t2, by, at, sets] of body.slice(0, 29)) {
    const g = round.replace('Bảng ', '');
    expect(sets).toBe('');
    expect(GROUP_TEAMS[g]).toContain(byLabel[t1]);
    expect(GROUP_TEAMS[g]).toContain(byLabel[t2]);
    expect(Number(no)).toBeGreaterThan(0);
    const [a, b] = [byLabel[t1], byLabel[t2]];
    const st = s.scores[matchKey(a, b)];
    if (matchKey(a, b) === 't16_t17') { expect([p1, p2, by, at]).toEqual(['', '', '', '']); continue; }
    const [x, y] = a < b ? [st.s1, st.s2] : [st.s2, st.s1];
    expect([Number(p1), Number(p2)], `${round} ${t1} – ${t2}`).toEqual([x, y]);
    expect(by).toBe('seed');
    // Giờ nhập has the date too (dd/mm/yyyy HH:MM, local time), so results from different days can be told apart.
    expect(at).toMatch(/^\d\d\/\d\d\/\d{4} \d\d:\d\d$/);
    expect(at).toBe(localStamp(st.at));
    checked++;
  }
  expect(checked).toBe(28);
  const ko = body.slice(29).map((r) => r.slice(0, 7));
  const L = (id) => label(s, id);
  expect(ko).toEqual([
    ['Tứ kết 1', '', L('t01'), '15', '21', L('t07'), ''],
    ['Tứ kết 2', '', L('t13'), '21', '12', L('t06'), ''],
    ['Tứ kết 3', '', L('t05'), '21', '19', L('t14'), ''],
    ['Tứ kết 4', '', L('t10'), '8', '21', L('t02'), ''],
    ['Bán kết 1', '', L('t07'), '21', '18', L('t13'), 'Hà'],
    ['Bán kết 2', '', L('t05'), '5', '21', L('t02'), ''],
    ['Chung kết', '', L('t07'), '21', '17', L('t02'), ''],
  ]);
  expect(body.slice(29).map((r) => r[8])).toEqual(['', '', '', '', '', '', '']); // old one-score records: no sets
  // Seeded group scores are on 1 Jan 2026 from 07:00 UTC (14:00 in Vietnam; the hour depends on how many were seeded before); KO scores at 1–7 ms after the epoch
  // (01/01/1970 08:00 in Vietnam, then UTC+8).
  expect(body.slice(0, 29).filter((r) => r[7]).every((r) => /^01\/01\/2026 \d\d:\d\d$/.test(r[7]))).toBe(true);
  expect(body.slice(29).map((r) => r[7])).toEqual([1, 2, 3, 4, 5, 6, 7].map(localStamp));
  expect(errors).toEqual([]);
});
