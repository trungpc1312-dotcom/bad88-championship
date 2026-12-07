// AC7–AC10: group standings with ties, tentative quarter-finals, knockout progression, manual overrides.
import { test, expect, seed, tab, enterGroupScore, enterKoScore, readStandings, readBracketCard, getState, getLogs, label, allGroupScores, sc, KEY, noSideScroll, tapEl } from './helpers.mjs';

async function playGroupA(page, games) {
  for (const [x, y, sx, sy] of games) await enterGroupScore(page, x, y, sx, sy);
  await tab(page, 'groups');
  await page.locator('.seg [data-group="A"]').click();
  await expect(page.locator('h2', { hasText: 'Bảng xếp hạng A' })).toContainText('Đã xong');
  return readStandings(page);
}

test.describe('AC7: xếp hạng bảng', () => {
  test('2 đội bằng điểm → xét đối đầu trước hiệu số (cả cặp Nhất/Nhì và cặp Ba/Tư)', async ({ page, errors }) => {
    const s = await seed(page);
    // t01 & t02: 2 wins each, t02 beat t01 but t01 has the much better diff.
    // t03 & t04: 1 win each, t03 beat t04 but t04 has the better diff.
    const rows = await playGroupA(page, [
      ['t01', 't02', 19, 21], ['t01', 't03', 21, 0], ['t01', 't04', 21, 0],
      ['t02', 't03', 21, 19], ['t02', 't04', 0, 21], ['t03', 't04', 21, 19],
    ]);
    expect(rows.map((r) => r.name)).toEqual(['t02', 't01', 't03', 't04'].map((id) => label(s, id)));
    expect(rows.map((r) => r.pts)).toEqual([2, 2, 1, 1]);
    expect(rows.map((r) => r.diff)).toEqual(['-17', '+40', '-21', '-2']);
    expect(rows.map((r) => r.played)).toEqual([3, 3, 3, 3]);
    // Top two are highlighted as qualifiers.
    await expect(page.locator('table.st tbody tr.q')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('3 đội bằng điểm, đối đầu vòng tròn → hiệu số toàn bảng (Q3)', async ({ page, errors }) => {
    const s = await seed(page);
    // t01>t02, t02>t03, t03>t01; all beat t04. Overall diff: t01 +20, t03 +7, t02 +6.
    const rows = await playGroupA(page, [
      ['t01', 't02', 21, 10], ['t02', 't03', 21, 15], ['t03', 't01', 21, 19],
      ['t01', 't04', 21, 10], ['t02', 't04', 21, 10], ['t03', 't04', 21, 10],
    ]);
    expect(rows.map((r) => r.name)).toEqual(['t01', 't03', 't02', 't04'].map((id) => label(s, id)));
    expect(rows.map((r) => r.diff)).toEqual(['+20', '+7', '+6', '-33']);
    expect(errors).toEqual([]);
  });

  test('3 đội bằng điểm và bằng hiệu số → tổng điểm ghi được', async ({ page, errors }) => {
    const s = await seed(page);
    // Circular again; every tied team ends on +11, points scored t01 61, t03 57, t02 52.
    const rows = await playGroupA(page, [
      ['t01', 't02', 21, 10], ['t02', 't03', 21, 15], ['t03', 't01', 21, 19],
      ['t01', 't04', 21, 19], ['t02', 't04', 21, 5], ['t03', 't04', 21, 6],
    ]);
    expect(rows.map((r) => r.name)).toEqual(['t01', 't03', 't02', 't04'].map((id) => label(s, id)));
    expect(rows.slice(0, 3).map((r) => r.diff)).toEqual(['+11', '+11', '+11']);
    expect(errors).toEqual([]);
  });

  test('bảng 5 đội (D): 10 trận, thứ hạng và số trận đúng', async ({ page, errors }) => {
    // t17 wins everything, then t13 > t14 > t15 > t16.
    const order = ['t17', 't13', 't14', 't15', 't16'];
    const scores = [];
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) scores.push(sc(order[i], order[j], 21, 5 + i + j));
    const s = await seed(page, { scores: Object.fromEntries(scores) });
    await tab(page, 'groups');
    await page.locator('.seg [data-group="D"]').click();
    await expect(page.locator('.match[data-match]')).toHaveCount(10);
    await expect(page.locator('h2', { hasText: 'Các trận bảng D' })).toContainText('(10/10)');
    const rows = await readStandings(page);
    expect(rows.map((r) => r.name)).toEqual(order.map((id) => label(s, id)));
    expect(rows.map((r) => r.pts)).toEqual([4, 3, 2, 1, 0]);
    expect(errors).toEqual([]);
  });
});

test.describe('AC8: tứ kết tạm tính', () => {
  test('vòng bảng chưa xong → đội tạm tính; xong bảng → đội chính thức', async ({ page, errors }) => {
    const all = allGroupScores();
    // Group A finished, group B has one match missing (t07 vs t08).
    const scores = Object.fromEntries(Object.entries(all).filter(([k]) => k !== 't07_t08'));
    const s = await seed(page, { scores });
    await tab(page, 'bracket');
    // QF1 = A1 vs best 3rd of B/D: B3 (t07) has 1 win so far, D3 (t15) 2 wins -> t15, still tentative.
    let qf1 = await readBracketCard(page, 'QF1');
    expect(qf1[0]).toMatchObject({ name: label(s, 't01'), tmp: false });
    expect(qf1[1]).toMatchObject({ name: label(s, 't15'), tmp: true });
    const qf2 = await readBracketCard(page, 'QF2');
    expect(qf2[0]).toMatchObject({ name: label(s, 't13'), tmp: false });
    expect(qf2[1]).toMatchObject({ name: label(s, 't06'), tmp: true });
    const qf3 = await readBracketCard(page, 'QF3');
    expect(qf3[0]).toMatchObject({ name: label(s, 't05'), tmp: true });
    expect(qf3[1]).toMatchObject({ name: label(s, 't14'), tmp: false });
    // The knockout sheet warns that the teams can still change, and score entry waits until both teams are final.
    await tapEl(page.locator('.bcard[data-ko="QF1"]'));
    await expect(page.locator('#sheet .banner')).toContainText('chưa xong');
    await expect(page.locator('#sheet #sa')).toHaveCount(0);
    await expect(page.locator('#sheet #save')).toHaveCount(0);
    await page.locator('#sheet [data-close]').last().click();
    // Not yet on the home screen's "ready" list.
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="QF1"]')).toHaveCount(0);

    // t07 wins 21–12: 2 wins like t15 but point difference −1 vs 0 -> t15 stays, now final.
    await enterGroupScore(page, 't07', 't08', 21, 12);
    await tab(page, 'bracket');
    qf1 = await readBracketCard(page, 'QF1');
    expect(qf1[1]).toMatchObject({ name: label(s, 't15'), tmp: false });
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="QF1"]')).toHaveCount(1);
    await expect(page.locator('.match.ko[data-ko="QF1"]')).not.toContainText('tạm');
    expect(errors).toEqual([]);
  });

  // BUG-T2 (fixed): on phones (vertical bracket) a tentative team was only set in italics; there was no "tạm" mark
  // and no legend explaining the italics (the legend existed only in the ≥760px layout).
  test('trên điện thoại, đội tạm tính có chữ "tạm" (hoặc chú thích) trên sơ đồ', async ({ page, errors }) => {
    await seed(page, { scores: Object.fromEntries([sc('t01', 't02', 21, 10)]) });
    await tab(page, 'bracket');
    const qf1 = await readBracketCard(page, 'QF1');
    expect(qf1[0].tmp).toBe(true);
    const marked = (await page.locator('.bcard[data-ko="QF1"]').innerText()).includes('tạm')
      || (await page.locator('#view').innerText()).includes('tạm tính');
    expect(marked, 'đội tạm tính phải được đánh dấu "tạm"').toBe(true);
    // Each tentative name has its own tag, and a one-line legend explains it.
    await expect(page.locator('.bcard[data-ko="QF1"] .bt').first().locator('.tag')).toHaveText('tạm');
    await expect(page.locator('.vlegend')).toContainText('vòng bảng chưa xong');
    // Once every group is finished there is no tag and no legend.
    await seed(page, { scores: allGroupScores() });
    await tab(page, 'bracket');
    await expect(page.locator('.bcard[data-ko="QF1"]')).not.toContainText('tạm');
    await expect(page.locator('.bcard .tag')).toHaveCount(0);
    await expect(page.locator('.vlegend')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('AC9: nhánh loại trực tiếp', () => {
  test('đội thắng tứ kết đi tiếp đúng nhánh; chung kết có điểm → Vô địch, Á quân', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await tab(page, 'bracket');
    // Seeds from the standings: A1 t01, A2 t02, B1 t05, B2 t06, C1 t10, D1 t13, D2 t14; best 3rd: B3 t07 and
    // D3 t15 fully level -> group B first (BTC can pick by hand).
    const pairs = { QF1: ['t01', 't07'], QF2: ['t13', 't06'], QF3: ['t05', 't14'], QF4: ['t10', 't02'] };
    for (const [id, [a, b]] of Object.entries(pairs)) {
      const c = await readBracketCard(page, id);
      expect(c.map((x) => x.name), id).toEqual([label(s, a), label(s, b)]);
      expect(c.some((x) => x.tmp), `${id} không còn tạm`).toBe(false);
    }
    const sf1 = await readBracketCard(page, 'SF1');
    expect(sf1.map((x) => x.name)).toEqual(['Thắng TK1', 'Thắng TK2']);

    await enterKoScore(page, 'QF1', 15, 21); // t07
    await enterKoScore(page, 'QF2', 21, 12); // t13
    await enterKoScore(page, 'QF3', 21, 19); // t05
    await enterKoScore(page, 'QF4', 8, 21); // t02
    await tab(page, 'bracket');
    const qf1 = await readBracketCard(page, 'QF1');
    expect(qf1).toMatchObject([{ win: false, text: `${label(s, 't01')}15` }, { win: true, text: `${label(s, 't07')}21` }]);
    expect((await readBracketCard(page, 'SF1')).map((x) => x.name)).toEqual([label(s, 't07'), label(s, 't13')]);
    expect((await readBracketCard(page, 'SF2')).map((x) => x.name)).toEqual([label(s, 't05'), label(s, 't02')]);
    expect((await readBracketCard(page, 'F')).map((x) => x.name)).toEqual(['Thắng BK1', 'Thắng BK2']);
    await expect(page.locator('.card.champ')).toHaveCount(0);
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="SF1"]')).toHaveCount(1);
    await expect(page.locator('.recent').first()).toContainText('Tứ kết');

    // Semi-final/final scores use the legacy one-score format here: multi-set entry is AC20 (being built),
    // and AC20 requires old one-score data to stay readable.
    await page.evaluate((k) => {
      const st = JSON.parse(localStorage.getItem(k));
      st.ko.SF1 = { score: { a: 21, b: 18, at: Date.now() } };
      st.ko.SF2 = { score: { a: 5, b: 21, at: Date.now() } };
      st.ko.F = { score: { a: 21, b: 17, at: Date.now() } };
      localStorage.setItem(k, JSON.stringify(st));
    }, KEY);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await tab(page, 'bracket');
    expect((await readBracketCard(page, 'F')).map((x) => [x.name, x.win])).toEqual([[label(s, 't07'), true], [label(s, 't02'), false]]);
    const champ = page.locator('.card.champ');
    await expect(champ.locator('.champ-name')).toHaveText(label(s, 't07'));
    await expect(champ).toContainText('1.000.000đ + HCV');
    await expect(champ.locator('.runner')).toContainText(`Á quân: ${label(s, 't02')}`);
    await expect(champ.locator('.runner')).toContainText('700.000đ');
    await noSideScroll(page);
    await tab(page, 'home');
    await expect(page.locator('.card.champ .champ-name')).toHaveText(label(s, 't07'));
    expect(errors).toEqual([]);
  });

  // BUG-T1 (tứ kết, fixed): the decided rule is 21 without deuce for quarter-finals as well.
  test('tứ kết từ chối tỉ số có đội thắng quá 21 (Q1/Q2)', async ({ page, errors }) => {
    await seed(page, { scores: allGroupScores() });
    await tab(page, 'bracket');
    await tapEl(page.locator('.bcard[data-ko="QF1"]'));
    await page.locator('#sa').fill('23');
    await page.locator('#sb').fill('21');
    await page.locator('#save').click();
    await expect(page.locator('#sheet')).toBeVisible({ timeout: 1500 });
    await expect(page.locator('#sheet #err')).not.toBeEmpty();
    expect((await getState(page)).ko?.QF1?.score).toBeUndefined();
    expect(errors).toEqual([]);
  });

  // BUG-T3 (fixed): a knockout score was stored without the teams that played it. When a group result was corrected
  // after the quarter-final was played, the new group winner silently inherited that quarter-final result.
  // Now the score keeps its teams; the match shows "Đội đã thay đổi, kiểm tra lại" and has no winner.
  test('sửa điểm vòng bảng sau khi đã đánh tứ kết không gán kết quả tứ kết cho đội chưa đánh', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await enterKoScore(page, 'QF1', 21, 15); // t01 (A1) beats t07
    expect((await readBracketCard(page, 'SF1'))[0].name).toBe(label(s, 't01'));
    // Correction: t02 actually beat t01 → t02 becomes A1, t01 drops to A2.
    await enterGroupScore(page, 't01', 't02', 18, 21);
    await tab(page, 'bracket');
    const qf1 = await readBracketCard(page, 'QF1');
    expect(qf1[0].name).toBe(label(s, 't02'));
    expect(qf1[0].win, 't02 chưa đánh tứ kết 1 nên không thể là đội thắng').toBe(false);
    expect((await readBracketCard(page, 'SF1'))[0].name, 't02 không được tự vào bán kết').not.toBe(label(s, 't02'));
    expect(qf1.some((x) => x.win), 'không đội nào được tính thắng').toBe(false);
    await expect(page.locator('.bcard[data-ko="QF1"] .ko-stale')).toHaveText('Đội đã thay đổi, kiểm tra lại');
    expect((await readBracketCard(page, 'SF1'))[0].name).toBe('Thắng TK1');
    // Home lists the match again (needs checking), with the same warning.
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="QF1"] .ko-stale')).toHaveText('Đội đã thay đổi, kiểm tra lại');
    expect(errors).toEqual([]);
  });
});

test.describe('AC10: sửa tay', () => {
  test('sửa tay thứ hạng → nhánh đấu theo; "Dùng lại thứ hạng tự động" trả về như cũ', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await tab(page, 'groups');
    await page.locator('.seg [data-group="A"]').click();
    await page.locator('[data-rank="A"]').click();
    await page.locator('[data-mv="2|-1"]').click(); // t03 up to 2nd
    await page.locator('[data-mv="1|-1"]').click(); // t03 up to 1st
    await page.locator('#save').click();
    await expect(page.locator('#sheet')).toBeHidden();
    let rows = await readStandings(page);
    expect(rows.map((r) => r.name)).toEqual(['t03', 't01', 't02', 't04'].map((id) => label(s, id)));
    await expect(page.locator('#view')).toContainText('Thứ hạng đang được sửa tay');
    await tab(page, 'bracket');
    expect((await readBracketCard(page, 'QF1'))[0].name).toBe(label(s, 't03'));
    expect((await readBracketCard(page, 'QF4'))[1].name).toBe(label(s, 't01'));

    await tab(page, 'groups');
    await page.locator('[data-rank="A"]').click();
    await page.locator('#auto').click();
    await expect(page.locator('#sheet')).toBeHidden();
    rows = await readStandings(page);
    expect(rows.map((r) => r.name)).toEqual(['t01', 't02', 't03', 't04'].map((id) => label(s, id)));
    await expect(page.locator('#view')).not.toContainText('Thứ hạng đang được sửa tay');
    await tab(page, 'bracket');
    expect((await readBracketCard(page, 'QF1'))[0].name).toBe(label(s, 't01'));
    expect((await readBracketCard(page, 'QF4'))[1].name).toBe(label(s, 't02'));
    const logs = await getLogs(page);
    expect(logs.map((l) => l.text)).toEqual(['Bảng A: dùng lại thứ hạng tự động', expect.stringContaining('Sửa tay thứ hạng bảng A')]);
    expect(errors).toEqual([]);
  });

  test('chọn tay đội trong trận loại trực tiếp → nhánh theo; chọn "Tự động" → như cũ', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await tab(page, 'bracket');
    await tapEl(page.locator('.bcard[data-ko="QF2"]'));
    await page.locator('#oa').selectOption('t11');
    await page.locator('#teams').click();
    await expect(page.locator('#sheet')).toBeHidden();
    expect((await readBracketCard(page, 'QF2')).map((x) => x.name)).toEqual([label(s, 't11'), label(s, 't06')]);
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="QF2"]')).toContainText('sửa tay');

    await enterKoScore(page, 'QF2', 21, 10);
    expect((await readBracketCard(page, 'SF1'))[1].name).toBe(label(s, 't11'));

    // Pick a team for a semi-final slot directly as well.
    await tapEl(page.locator('.bcard[data-ko="SF2"]'));
    await page.locator('#ob').selectOption('t15');
    await page.locator('#teams').click();
    await expect(page.locator('#sheet')).toBeHidden();
    expect((await readBracketCard(page, 'SF2'))[1].name).toBe(label(s, 't15'));

    await tapEl(page.locator('.bcard[data-ko="QF2"]'));
    await expect(page.locator('#oa')).toHaveValue('t11');
    await page.locator('#oa').selectOption('');
    await page.locator('#teams').click();
    await expect(page.locator('#sheet')).toBeHidden();
    expect((await readBracketCard(page, 'QF2')).map((x) => x.name)).toEqual([label(s, 't13'), label(s, 't06')]);
    await tapEl(page.locator('.bcard[data-ko="SF2"]'));
    await page.locator('#ob').selectOption('');
    await page.locator('#teams').click();
    await expect(page.locator('#sheet')).toBeHidden();
    expect((await readBracketCard(page, 'SF2')).map((x) => x.name)).toEqual(['Thắng TK3', 'Thắng TK4']);
    // The QF2 score belongs to t11–t06. Back on "Tự động" (t13–t06) it no longer counts: no winner, SF1 waits,
    // and the match is flagged on the bracket and on the home screen so someone checks it.
    expect((await readBracketCard(page, 'QF2')).some((x) => x.win)).toBe(false);
    await expect(page.locator('.bcard[data-ko="QF2"] .ko-stale')).toHaveText('Đội đã thay đổi, kiểm tra lại');
    expect((await readBracketCard(page, 'SF1'))[1].name).toBe('Thắng TK2');
    await tab(page, 'home');
    await expect(page.locator('.match.ko[data-ko="QF2"] .ko-stale')).toHaveText('Đội đã thay đổi, kiểm tra lại');
    await expect(page.locator('.match.ko[data-ko="QF2"] .side.win')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('không chọn được cùng một đội cho cả hai bên', async ({ page, errors }) => {
    await seed(page, { scores: allGroupScores() });
    await tab(page, 'bracket');
    await tapEl(page.locator('.bcard[data-ko="QF1"]'));
    await page.locator('#oa').selectOption('t03');
    await page.locator('#ob').selectOption('t03');
    await page.locator('#teams').click();
    // The error is shown in the sheet, next to the team pickers.
    await expect(page.locator('#sheet #perr')).toContainText('Hai đội phải khác nhau');
    await expect(page.locator('#sheet')).toBeVisible();
    // Nor a team that already plays another quarter-final (t10 = C1 is in Tứ kết 4).
    await page.locator('#oa').selectOption('t10');
    await page.locator('#ob').selectOption('');
    await page.locator('#teams').click();
    await expect(page.locator('#sheet #perr')).toContainText('Tứ kết 4');
    expect((await getState(page)).ko?.QF1).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
