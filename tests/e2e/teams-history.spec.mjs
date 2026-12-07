// AC11–AC15: teams, deleting teams, history/restore, XOA confirmation, special characters.
import { test, expect, seed, tab, tapEl, openApp, makeTestData, enterGroupScore, enterKoScore, readStandings, readBracketCard, getState, getLogs, label, allGroupScores, sc, buildState } from './helpers.mjs';


async function openHistory(page) {
  await tab(page, 'home');
  await tapEl(page.locator('[data-history]'));
  await expect(page.locator('#sheet h3')).toHaveText('Lịch sử thay đổi');
}
async function restore(page, text) {
  await openHistory(page);
  const entry = page.locator('.log', { has: page.locator('.log-text', { hasText: text }) }).first();
  await tapEl(entry.locator('[data-restore]'));
  await expect(page.locator('#sheet h3')).toHaveText('Xác nhận');
  // Restoring a whole snapshot (Tạo dữ liệu thử / Xóa toàn bộ) asks for XOA (BUG-T6).
  if (await page.locator('#sheet #cw').count()) await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');
}
async function editTeam(page, id) {
  await tab(page, 'teams');
  await tapEl(page.locator(`[data-edit-team="${id}"]`));
  await expect(page.locator('#sheet h3')).toHaveText('Sửa đội');
}
const optionValues = (page, sel) => page.locator(`${sel} option`).evaluateAll((os) => os.map((o) => o.value));
const teamsIn = (st, g) => Object.values(st.teams).filter((t) => t.group === g).length;

test.describe('AC11: đội', () => {
  test('không chọn được VĐV đã có đội; thêm đội chỉ với VĐV còn trống', async ({ page, errors }) => {
    await seed(page);
    await editTeam(page, 't01');
    expect(await optionValues(page, '#p1')).toEqual(['', 'a01']);
    expect(await optionValues(page, '#p2')).toEqual(['', 'b01']);
    await page.locator('#sheet [data-close]').last().click();

    // All 34 players used: "Thêm đội" has nobody to pick and refuses to save.
    await tapEl(page.locator('[data-add-team]'));
    expect(await optionValues(page, '#p1')).toEqual(['']);
    await page.locator('#save').click();
    await expect(page.locator('#sheet #err')).toHaveText('Chọn đủ 2 VĐV.');
    await page.locator('#sheet [data-close]').last().click();

    // Free one pair by deleting t17, then add it back as a new team.
    await editTeam(page, 't17');
    await page.locator('#del').click();
    await page.locator('#yes').click();
    await expect(page.locator('#toast')).toContainText('Đã xóa đội');
    await tapEl(page.locator('[data-add-team]'));
    expect(await optionValues(page, '#p1')).toEqual(['', 'a17']);
    expect(await optionValues(page, '#p2')).toEqual(['', 'b17']);
    await expect(page.locator('#grp')).toHaveValue('D'); // the only group with room
    await page.locator('#p1').selectOption('a17');
    await page.locator('#p2').selectOption('b17');
    await page.locator('#save').click();
    await expect(page.locator('#toast')).toContainText('Đã thêm đội');
    const st = await getState(page);
    expect(Object.keys(st.teams)).toHaveLength(17);
    const used = Object.values(st.teams).flatMap((t) => [t.p1, t.p2]);
    expect(new Set(used).size).toBe(34);
    await expect(page.locator('h2', { hasText: 'Đội theo bảng' })).toContainText('17/17');
    expect(errors).toEqual([]);
  });

  // BUG-T4 (fixed): the team sheet let you pick any group; nothing stopped a 5th team in A/B/C or a 6th in D (sizes now A 4, B 5, C 3, D 5).
  test('không vượt số đội tối đa mỗi bảng (A 4, B 5, C 3, D 5)', async ({ page, errors }) => {
    await seed(page);
    await editTeam(page, 't13');
    await page.locator('#grp').selectOption('A');
    await page.locator('#save').click();
    await expect(page.locator('#sheet #err')).toContainText('Bảng A đã đủ 4 đội');
    await expect(page.locator('#sheet')).toBeVisible();
    const st = await getState(page);
    expect(teamsIn(st || buildState(), 'A'), 'bảng A phải giữ tối đa 4 đội').toBeLessThanOrEqual(4);
    expect(st.teams.t13.group).toBe('D');
    // D is full too (5): a team from A cannot move there.
    await page.locator('#sheet [data-close]').last().click();
    await editTeam(page, 't01');
    await page.locator('#grp').selectOption('D');
    await page.locator('#save').click();
    await expect(page.locator('#sheet #err')).toContainText('Bảng D đã đủ 5 đội');
    expect(teamsIn(await getState(page), 'D')).toBe(5);
    expect(errors).toEqual([]);
  });
});

test.describe('AC12: xóa đội', () => {
  test('xóa đội → các trận của đội không còn tính, app không lỗi, khôi phục được', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await editTeam(page, 't04');
    await page.locator('#del').click();
    await expect(page.locator('#sheet')).toContainText('Điểm các trận của đội sẽ không còn tính');
    await page.locator('#yes').click();
    await expect(page.locator('#toast')).toContainText('Đã xóa đội');

    await tab(page, 'groups');
    await page.locator('.seg [data-group="A"]').click();
    await expect(page.locator('.seg [data-group="A"] small')).toHaveText('3 đội');
    await expect(page.locator('.match[data-match]')).toHaveCount(3);
    const rows = await readStandings(page);
    expect(rows.map((r) => r.name)).toEqual(['t01', 't02', 't03'].map((id) => label(s, id)));
    expect(rows.map((r) => [r.played, r.won, r.pts])).toEqual([[2, 2, 2], [2, 1, 1], [2, 0, 0]]);
    for (const t of ['home', 'groups', 'bracket', 'teams']) {
      await tab(page, t);
      await expect(page.locator('#view'), `tab ${t}`).not.toContainText('?');
    }
    await tab(page, 'home');
    await expect(page.locator('.card', { hasText: 'trận' }).first()).toContainText('26 / 26 trận');
    await tab(page, 'bracket');
    expect((await readBracketCard(page, 'QF1'))[0].name).toBe(label(s, 't01'));

    await restore(page, 'Xóa đội');
    await tab(page, 'groups');
    await expect(page.locator('.match.done[data-match]')).toHaveCount(6);
    expect(errors).toEqual([]);
  });

  // BUG-T5 (fixed): a team picked by hand for a knockout slot could be deleted; the bracket then showed "?" in that slot.
  // Deleting the team now clears the manual pick, so the slot goes back to automatic (A1 = t01).
  test('xóa đội đang được chọn tay ở nhánh đấu không để lại ô "?"', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores(), ko: { QF1: { a: 't03' } } });
    await editTeam(page, 't03');
    await page.locator('#del').click();
    await page.locator('#yes').click();
    await expect(page.locator('#toast')).toContainText('Đã xóa đội');
    await tab(page, 'bracket');
    const qf1 = await readBracketCard(page, 'QF1');
    expect(qf1[0].name).not.toBe('?');
    expect(qf1[0].name).toBe(label(s, 't01'));
    expect((await getState(page)).ko?.QF1?.a).toBeUndefined();
    await tab(page, 'home');
    await expect(page.locator('#view')).not.toContainText('?');
    expect(errors).toEqual([]);
  });
});

test.describe('AC13: lịch sử và khôi phục', () => {
  test('mọi thay đổi điểm/đội/thứ hạng vào Lịch sử và khôi phục được', async ({ page, errors }) => {
    const all = allGroupScores();
    const s = await seed(page, { scores: Object.fromEntries(Object.entries(all).filter(([k]) => k !== 't01_t02' && k !== 't03_t04')) });
    await enterGroupScore(page, 't01', 't02', 21, 15, { by: 'Lan' }); // 1
    await enterGroupScore(page, 't01', 't02', 21, 18); // 2 edit
    await enterGroupScore(page, 't03', 't04', 21, 9); // 3
    // 4 clear t03–t04
    await tab(page, 'groups');
    await tapEl(page.locator('.match[data-match*="t03"][data-match*="t04"]'));
    await page.locator('#clear').click();
    await expect(page.locator('#sheet')).toBeHidden();
    // 5 team edit: swap order numbers of t02
    await editTeam(page, 't02');
    await page.locator('#ord').fill('9');
    await page.locator('#save').click();
    await expect(page.locator('#toast')).toContainText('Đã lưu đội');
    // 6 rank override
    await tab(page, 'groups');
    await page.locator('.seg [data-group="B"]').click();
    await page.locator('[data-rank="B"]').click();
    await page.locator('[data-mv="1|-1"]').click();
    await page.locator('#save').click();
    // 7 KO team pick
    await tab(page, 'bracket');
    await tapEl(page.locator('.bcard[data-ko="QF2"]'));
    await page.locator('#oa').selectOption('t11');
    await page.locator('#teams').click();

    const texts = (await getLogs(page)).map((l) => l.text);
    expect(texts).toHaveLength(7);
    expect(texts[6]).toContain('21–15');
    expect(texts[5]).toMatch(/21–18|18–21/);
    expect(texts[5]).toContain('trước:');
    expect(texts[3]).toContain('xóa kết quả');
    expect(texts[2]).toContain('Sửa đội bảng A');
    expect(texts[1]).toContain('Sửa tay thứ hạng bảng B');
    expect(texts[0]).toContain('Tứ kết 2: đổi đội');
    await openHistory(page);
    await expect(page.locator('.log')).toHaveCount(7);
    await expect(page.locator('.log').last()).toContainText('Lan');
    await page.locator('#sheet [data-close]').last().click();

    // Restore each kind.
    await restore(page, 'Tứ kết 2: đổi đội');
    expect((await getState(page)).ko.QF2.a).toBeUndefined();
    await restore(page, 'Sửa tay thứ hạng bảng B');
    expect((await getState(page)).rankOverride.B).toBeUndefined();
    await restore(page, 'Sửa đội bảng A');
    expect((await getState(page)).teams.t02.order).toBe(2);
    await restore(page, 'xóa kết quả');
    expect((await getState(page)).scores.t03_t04).toMatchObject({ s1: 21, s2: 9 });
    await restore(page, '(trước: 21–15)');
    expect((await getState(page)).scores.t01_t02).toMatchObject({ s1: 21, s2: 15 });
    await tab(page, 'groups');
    await page.locator('.seg [data-group="A"]').click();
    await expect(page.locator('.match[data-match*="t01"][data-match*="t02"] .score')).toHaveText(/21–15|15–21/);
    // Restores are logged too and can themselves be undone.
    const logs = await getLogs(page);
    expect(logs).toHaveLength(12);
    expect(logs[0].text).toMatch(/^Khôi phục: /);
    await restore(page, 'Khôi phục: Bảng A');
    expect((await getState(page)).scores.t01_t02).toMatchObject({ s1: 21, s2: 18 });
    expect(errors).toEqual([]);
  });

  test('khôi phục "Tạo dữ liệu thử" đưa đội và điểm về như trước', async ({ page, errors }) => {
    const s = await seed(page, { scores: Object.fromEntries([sc('t01', 't02', 21, 3)]) });
    await makeTestData(page);
    expect((await getState(page)).scores).toEqual({});
    await restore(page, 'Tạo dữ liệu thử');
    const st = await getState(page);
    expect(st.teams).toEqual(s.teams);
    expect(Object.keys(st.scores)).toEqual(['t01_t02']);
    expect(errors).toEqual([]);
  });
});

test.describe('AC14: gõ XOA để xác nhận', () => {
  test('Tạo dữ liệu thử và Xóa toàn bộ chỉ chạy khi gõ đúng XOA', async ({ page, errors }) => {
    await openApp(page);
    await tab(page, 'teams');
    for (const word of ['', 'XO', 'OXA', 'XOÁ']) {
      await tapEl(page.locator('[data-test-data]'));
      await page.locator('#cw').fill(word);
      await page.locator('#yes').click();
      await expect(page.locator('#toast')).toHaveText('Gõ đúng chữ XOA');
      await expect(page.locator('#sheet')).toBeVisible();
      await page.locator('#sheet [data-close]').last().click();
    }
    expect((await getState(page))?.teams ?? {}).toEqual({});
    await makeTestData(page);
    const before = await getState(page);
    expect(Object.keys(before.teams)).toHaveLength(17);

    for (const word of ['', 'xo', 'DELETE']) {
      await tapEl(page.locator('[data-reset]'));
      await page.locator('#cw').fill(word);
      await page.locator('#yes').click();
      await expect(page.locator('#toast')).toHaveText('Gõ đúng chữ XOA');
      await page.locator('#sheet [data-close]').last().click();
    }
    expect((await getState(page)).teams).toEqual(before.teams);
    await tapEl(page.locator('[data-reset]'));
    await page.locator('#cw').fill('XOA');
    await page.locator('#yes').click();
    await expect(page.locator('#toast')).toHaveText('Đã xóa');
    const st = await getState(page);
    expect(st.teams).toEqual({});
    expect(st.scores).toEqual({});
    expect(Object.keys(st.players)).toHaveLength(34); // players stay
    expect(errors).toEqual([]);
  });

  // BUG-T6 (fixed): "Khôi phục" on a bulk entry (Tạo dữ liệu thử / Xóa toàn bộ) replaced ALL teams, scores, manual
  // ranks and knockout data after a single "Đồng ý" tap, with no XOA confirmation.
  test('khôi phục một mục thay toàn bộ dữ liệu cũng phải gõ XOA', async ({ page, errors }) => {
    await openApp(page);
    await makeTestData(page);
    const before = await getState(page);
    await openHistory(page);
    await tapEl(page.locator('.log', { hasText: 'Tạo dữ liệu thử' }).locator('[data-restore]'));
    await expect(page.locator('#sheet #cw'), 'phải có ô gõ XOA').toBeVisible({ timeout: 1500 });
    // Without XOA nothing is replaced.
    await page.locator('#yes').click();
    await expect(page.locator('#toast')).toHaveText('Gõ đúng chữ XOA');
    expect((await getState(page)).teams).toEqual(before.teams);
    expect(errors).toEqual([]);
  });
});

test.describe('AC15: ký tự đặc biệt', () => {
  const FULL = '<b>Bố</b> & "Mẹ" <img src=x onerror="window.__xss=1">';
  const SHORT = '<i>Tí</i>&"Tèo"';
  const BY = '<img src=x onerror="window.__xss=2">&"Ông"';

  test('tên VĐV / người nhập có < & " hiển thị đúng, không chạy thành mã', async ({ page, errors }) => {
    const s = await seed(page, { scores: allGroupScores() });
    await tab(page, 'teams');
    await tapEl(page.locator('[data-player="a01"]'));
    await page.locator('#full').fill(FULL);
    await page.locator('#short').fill(SHORT);
    await page.locator('#save').click();
    await expect(page.locator('#toast')).toContainText('Đã lưu');
    const lbl = `${SHORT} – ${label(s, 't01').split(' – ')[1]}`;

    const noInjected = async (where) => {
      const n = await page.evaluate(() => [...document.querySelectorAll('#view *, #sheet *')]
        .filter((e) => e.tagName === 'IMG' || (['I', 'B'].includes(e.tagName) && ['Tí', 'Bố'].includes(e.textContent.trim()))).length);
      expect(n, `có thẻ HTML lạ ở ${where}`).toBe(0);
      expect(await page.evaluate(() => window.__xss), `mã chạy ở ${where}`).toBeUndefined();
    };
    // Teams tab: team row, full names line, player list.
    await expect(page.locator('.team-row .names b').first()).toHaveText(lbl);
    await expect(page.locator('.team-row .names span').first()).toContainText(FULL);
    await expect(page.locator('[data-player="a01"]')).toHaveText(SHORT);
    await noInjected('tab Đội');
    await tapEl(page.locator('[data-player="a01"]'));
    await expect(page.locator('#sheet h3')).toHaveText(FULL);
    await expect(page.locator('#full')).toHaveValue(FULL);
    await noInjected('khung sửa VĐV');
    await page.locator('#sheet [data-close]').last().click();
    await editTeam(page, 't01');
    await expect(page.locator('#p1 option:checked')).toHaveText(FULL);
    await page.locator('#sheet [data-close]').last().click();

    // Groups: standings and score sheet, with a special "Người nhập".
    await tab(page, 'groups');
    await expect(page.locator('td.team').first()).toHaveText(lbl);
    await enterGroupScore(page, 't01', 't02', 21, 19, { by: BY });
    await noInjected('Vòng bảng');
    await tapEl(page.locator('.match[data-match*="t01"][data-match*="t02"]'));
    await expect(page.locator('#sheet')).toContainText(`bởi ${BY}`);
    await expect(page.locator('#sheet label', { hasText: SHORT })).toHaveCount(1);
    await noInjected('khung nhập điểm');
    await page.locator('#sheet [data-close]').last().click();

    // Home recent results + history + restore confirmation.
    await tab(page, 'home');
    await expect(page.locator('.recent').first()).toContainText(lbl);
    await noInjected('Trang chủ');
    await openHistory(page);
    await expect(page.locator('.log').first()).toContainText(BY);
    await expect(page.locator('.log-text').first()).toContainText(SHORT);
    await noInjected('Lịch sử');
    await tapEl(page.locator('[data-restore]').first());
    await expect(page.locator('#sheet .sub')).toContainText(SHORT);
    await noInjected('xác nhận khôi phục');
    await page.locator('#sheet [data-close]').last().click();

    // Bracket card + knockout sheet options.
    await tab(page, 'bracket');
    expect((await readBracketCard(page, 'QF1'))[0].name).toBe(lbl);
    await tapEl(page.locator('.bcard[data-ko="QF1"]'));
    await expect(page.locator('#sheet label[for="sa"]')).toHaveText(lbl);
    await expect(page.locator('#oa option[value="t01"]')).toHaveText(`A · ${lbl}`);
    await noInjected('khung tứ kết');
    await page.locator('#sheet [data-close]').last().click();
    expect((await getState(page)).players.a01).toMatchObject({ name: FULL, short: SHORT });
    expect(errors).toEqual([]);
  });
});

// Renaming a player was not written to the history, so it could not be undone with "Khôi phục".
test('AC13: đổi tên VĐV ghi vào Lịch sử, Khôi phục đưa tên cũ về', async ({ page, errors }) => {
  const s = await seed(page);
  const [pid, old] = Object.entries(s.players)[0];
  await tab(page, 'teams');
  await tapEl(page.locator(`[data-player="${pid}"]`));
  await page.locator('#full').fill('Nguyễn Văn Mới');
  await page.locator('#short').fill('Mới');
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu');
  await expect(page.locator(`[data-player="${pid}"]`)).toHaveText('Mới');
  const logs = await getLogs(page);
  expect(logs[0].path).toBe(`players.${pid}`);
  expect(logs[0].prev).toEqual(old);
  expect(logs[0].text).toContain(`Đổi tên VĐV: ${old.name} → Nguyễn Văn Mới`);
  expect(logs[0].text).toContain('Mới');
  await restore(page, 'Đổi tên VĐV');
  expect((await getState(page)).players[pid]).toEqual(old);
  await tab(page, 'teams');
  await expect(page.locator(`[data-player="${pid}"]`)).toHaveText(old.short || /\S/);
  expect(errors).toEqual([]);
});
