// Draw of 07/12/2026: groups A 4, B 5, C 3, D 5. Knockout of 8: A, B, D top 2 + C winner + best 3rd of B/D.
import { test, expect, seed, tab, tapEl, openApp, readStandings, readBracketCard, allGroupScores, getState, getLogs, label, noSideScroll, sc } from './helpers.mjs';
import { matchKey } from '../../js/logic.js';

test('nạp kết quả bốc thăm chính thức: 17 đội, bảng 4/5/3/5, tên như danh sách, khôi phục được', async ({ page, errors }) => {
  await openApp(page);
  await tab(page, 'teams');
  await tapEl(page.locator('[data-official-draw]'));
  await expect(page.locator('#sheet')).toContainText('A 4 đội, B 5, C 3, D 5');
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('17 đội chính thức');

  await tab(page, 'groups');
  for (const [g, n] of Object.entries({ A: 4, B: 5, C: 3, D: 5 })) {
    await expect(page.locator(`.seg [data-group="${g}"] small`)).toHaveText(`${n} đội`);
  }
  await page.locator('.seg [data-group="C"]').click();
  expect((await readStandings(page)).map((r) => r.name)).toEqual(['Anh Bình – Hoàng Nam', 'Nguyên – Đạt', 'Hoàng Thái – Tuấn Anh Uw']);
  await expect(page.locator('.match[data-match]')).toHaveCount(3);
  await page.locator('.seg [data-group="D"]').click();
  expect((await readStandings(page)).map((r) => r.name)).toContain('Trí Lõ – Chị Hương');
  await noSideScroll(page);

  const st = await getState(page);
  expect(Object.keys(st.teams)).toHaveLength(17);
  expect(new Set(Object.values(st.teams).flatMap((t) => [t.p1, t.p2])).size).toBe(34);
  expect(st.players.b17).toMatchObject({ name: 'Hương', short: 'Chị Hương', list: 2 });

  // Restore from history brings back the earlier teams and player names.
  await tab(page, 'home');
  await tapEl(page.locator('[data-history]'));
  await tapEl(page.locator('.log', { has: page.locator('.log-text', { hasText: 'bốc thăm chính thức' }) }).first().locator('[data-restore]'));
  if (await page.locator('#sheet #cw').count()) await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');
  const back = await getState(page);
  expect(Object.keys(back.teams)).toHaveLength(0);
  expect(back.players.b17.name).toBe('Hà Anh Tuấn');
  expect((await getLogs(page))[0].text).toContain('Khôi phục');
  expect(errors).toEqual([]);
});

test('bảng C chỉ Nhất đi tiếp; bảng B/D tô thêm đội hạng 3 tốt hơn', async ({ page, errors }) => {
  // B3 (t07) and D3 (t15) level except D3 beat D4 by more -> D3 is the best 3rd.
  const scores = allGroupScores();
  Object.assign(scores, Object.fromEntries([sc('t15', 't16', 21, 0)]));
  const s = await seed(page, { scores });
  await tab(page, 'groups');
  await page.locator('.seg [data-group="C"]').click();
  await expect(page.locator('table.st tbody tr.q')).toHaveCount(1);
  await expect(page.locator('.legend')).toContainText('Nhất vào tứ kết');
  await page.locator('.seg [data-group="B"]').click();
  await expect(page.locator('table.st tbody tr.q')).toHaveCount(2);
  await expect(page.locator('.legend')).toContainText('Hạng 3 tốt hơn của bảng B và D');
  await page.locator('.seg [data-group="D"]').click();
  await expect(page.locator('table.st tbody tr.q')).toHaveCount(3);
  expect((await readStandings(page))[2].name).toBe(label(s, 't15'));

  await tab(page, 'bracket');
  const qf1 = await readBracketCard(page, 'QF1');
  expect(qf1.map((x) => x.name)).toEqual([label(s, 't01'), label(s, 't15')]);
  // Nhánh A–C (Trung 09/12): TK2 = Nhất C – Nhì A
  const qf2 = await readBracketCard(page, 'QF2');
  expect(qf2.map((x) => x.name)).toEqual([label(s, 't10'), label(s, 't02')]);
  await expect(page.locator('#view')).not.toContainText('bằng nhau cả điểm');
  expect(errors).toEqual([]);
});

test('hạng 3 B và D bằng nhau mọi chỉ số → báo BTC chọn tay; chọn xong thì hết báo', async ({ page, errors }) => {
  const s = await seed(page, { scores: allGroupScores() });
  await tab(page, 'bracket');
  await expect(page.locator('#view')).toContainText('bằng nhau cả điểm, hiệu số và điểm ghi được');
  await tapEl(page.locator('.bcard[data-ko="QF1"]'));
  await expect(page.locator('#sheet')).toContainText('Hạng 3 tốt nhất B/D');
  await page.locator('#ob').selectOption('t15');
  await page.locator('#teams').click();
  await expect(page.locator('#sheet')).toBeHidden();
  expect((await readBracketCard(page, 'QF1'))[1].name).toBe(label(s, 't15'));
  await expect(page.locator('#view')).not.toContainText('bằng nhau cả điểm');
  expect((await getState(page)).ko.QF1.b).toBe('t15');

  // Before the groups are done there is no such warning (the 3rd place is still tentative).
  const partial = allGroupScores();
  delete partial[matchKey('t16', 't17')];
  await seed(page, { scores: partial });
  await tab(page, 'bracket');
  await expect(page.locator('#view')).not.toContainText('bằng nhau cả điểm');
  expect(errors).toEqual([]);
});
