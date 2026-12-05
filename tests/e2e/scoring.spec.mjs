// AC1–AC6: entering, validating, editing, clearing scores; two people at once; offline.
import { test, expect, seed, tab, openGroupMatch, enterGroupScore, readStandings, getState, getLogs, label, buildState, sc, noSideScroll, KEY , SHOW_BUGS } from './helpers.mjs';
import { matchKey } from '../../js/logic.js';

test.describe('Nhập điểm vòng bảng', () => {
  test('AC1: điểm hợp lệ hiện ngay ở trận, bảng xếp hạng và "Kết quả mới nhất"', async ({ page, errors }) => {
    const s = await seed(page);
    await enterGroupScore(page, 't01', 't02', 21, 15, { by: 'Trọng tài 1' });
    await expect(page.locator('#toast')).toContainText('Đã lưu kết quả');

    const { btn, flip } = await (async () => {
      const b = page.locator('.match[data-match="t01|t02|A"]');
      return (await b.count()) ? { btn: b, flip: false } : { btn: page.locator('.match[data-match="t02|t01|A"]'), flip: true };
    })();
    await expect(btn).toHaveClass(/done/);
    await expect(btn.locator('.score')).toHaveText(flip ? '15–21' : '21–15');
    await expect(btn.locator('.side.win')).toHaveText(label(s, 't01'));

    const rows = await readStandings(page);
    expect(rows[0]).toMatchObject({ name: label(s, 't01'), played: 1, won: 1, lost: 0, diff: '+6', pts: 1 });
    const loser = rows.find((r) => r.name === label(s, 't02'));
    expect(loser).toMatchObject({ played: 1, won: 0, lost: 1, diff: '-6', pts: 0 });
    await expect(page.locator('h2', { hasText: 'Các trận bảng A' })).toContainText('(1/6)');

    await tab(page, 'home');
    const recent = page.locator('.recent').first();
    await expect(recent).toContainText(label(s, 't01'));
    await expect(recent).toContainText(label(s, 't02'));
    await expect(recent.locator('b')).toHaveText(flip ? '15–21' : '21–15');
    await expect(page.locator('.card', { hasText: 'trận' }).first()).toContainText('1 / 28 trận');

    const st = await getState(page);
    expect(st.scores[matchKey('t01', 't02')]).toMatchObject({ s1: 21, s2: 15, by: 'Trọng tài 1' });
    expect(errors).toEqual([]);
  });

  test('AC2: điểm không hợp lệ (bằng nhau, thiếu, ngoài 0–30, thắng chưa tới 21) không lưu, báo lỗi trong khung nhập', async ({ page, errors }) => {
    await seed(page);
    await openGroupMatch(page, 't01', 't02');
    const cases = [['21', '21'], ['', ''], ['21', ''], ['', '15'], ['31', '5'], ['21', '-1'], ['20', '18'], ['0', '0'], ['ab', '21']];
    for (const [a, b] of cases) {
      await page.locator('#sa').fill(a);
      await page.locator('#sb').fill(b);
      await page.locator('#err').evaluate((e) => (e.textContent = ''));
      await page.locator('#save').click();
      await expect(page.locator('#sheet'), `${a}–${b} không được đóng khung nhập`).toBeVisible();
      await expect(page.locator('#sheet #err'), `${a}–${b} phải báo lỗi`).not.toBeEmpty();
      await expect(page.locator('#sheet #err')).toBeInViewport();
    }
    const st = await getState(page);
    expect(st?.scores ?? {}).toEqual({});
    expect(await getLogs(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  // Luật đã chốt (Q1, 05/12): chạm 21 không deuce: đội thắng đúng 21, đội thua 0–20.
  test('AC2 (Q1): 21–20 là hợp lệ', async ({ page, errors }) => {
    await seed(page);
    await enterGroupScore(page, 't01', 't02', 21, 20);
    await expect(page.locator('#toast')).toContainText('Đã lưu');
    expect(errors).toEqual([]);
  });

  // BUG-T1: app accepts deuce scores (winner > 21) in group matches although the rule is "chạm 21 không deuce".
  test('AC2 (Q1): vòng bảng từ chối tỉ số có đội thắng quá 21 (22–20, 25–10, 30–28)', async ({ page, errors }) => {
    test.fail(!SHOW_BUGS, 'BUG-T1: validateScore chấp nhận đội thắng 22–30 điểm');
    await seed(page);
    await openGroupMatch(page, 't01', 't02');
    for (const [a, b] of [['22', '20'], ['25', '10'], ['30', '28'], ['10', '23']]) {
      await page.locator('#sa').fill(a);
      await page.locator('#sb').fill(b);
      await page.locator('#save').click();
      await expect(page.locator('#sheet'), `${a}–${b} phải bị từ chối`).toBeVisible({ timeout: 1500 });
      await expect(page.locator('#sheet #err')).not.toBeEmpty();
    }
    expect((await getState(page))?.scores ?? {}).toEqual({});
    expect(errors).toEqual([]);
  });

  test('AC3: sửa điểm thay điểm cũ, Lịch sử ghi cả điểm trước', async ({ page, errors }) => {
    const s = await seed(page);
    // t04 vs t02 is shown with t04 on the left (team ids out of order) – checks orientation too.
    await enterGroupScore(page, 't04', 't02', 21, 15);
    const { btn, flip } = await openGroupMatch(page, 't04', 't02');
    await expect(page.locator('#sa')).toHaveValue(flip ? '15' : '21');
    await expect(page.locator('#sb')).toHaveValue(flip ? '21' : '15');
    await page.locator('#sa').fill(flip ? '21' : '18');
    await page.locator('#sb').fill(flip ? '18' : '21');
    await page.locator('#save').click();
    await expect(page.locator('#sheet')).toBeHidden();
    await expect(btn.locator('.score')).toHaveText(flip ? '21–18' : '18–21');
    const rows = await readStandings(page);
    expect(rows.find((r) => r.name === label(s, 't02'))).toMatchObject({ won: 1, pts: 1, diff: '+3' });
    expect(rows.find((r) => r.name === label(s, 't04'))).toMatchObject({ won: 0, pts: 0, diff: '-3' });

    await tab(page, 'home');
    await page.locator('[data-history]').click();
    const first = page.locator('.log').first();
    const L = flip ? [label(s, 't02'), label(s, 't04')] : [label(s, 't04'), label(s, 't02')];
    const prev = flip ? '15–21' : '21–15';
    const now = flip ? '21–18' : '18–21';
    await expect(first.locator('.log-text')).toHaveText(`Bảng A: ${L[0]} ${now} ${L[1]} (trước: ${prev})`);
    await expect(page.locator('.log')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('AC4: xóa kết quả → trận về "Nhập điểm", bảng xếp hạng tính lại', async ({ page, errors }) => {
    const s = await seed(page, { scores: Object.fromEntries([sc('t01', 't02', 21, 15), sc('t03', 't04', 21, 5)]) });
    const { btn } = await openGroupMatch(page, 't01', 't02');
    await page.locator('#clear').click();
    await expect(page.locator('#sheet')).toBeHidden();
    await expect(page.locator('#toast')).toContainText('Đã xóa kết quả');
    await expect(btn).not.toHaveClass(/done/);
    await expect(btn.locator('.enter')).toHaveText('Nhập điểm');
    const rows = await readStandings(page);
    expect(rows.find((r) => r.name === label(s, 't01'))).toMatchObject({ played: 0, won: 0, pts: 0, diff: '0' });
    expect(rows.find((r) => r.name === label(s, 't02'))).toMatchObject({ played: 0, lost: 0, pts: 0 });
    expect(rows[0].name).toBe(label(s, 't03'));
    await tab(page, 'home');
    await expect(page.locator('.recent')).toHaveCount(1);
    expect((await getState(page)).scores[matchKey('t01', 't02')]).toBeUndefined();
    expect(errors).toEqual([]);
  });
});

test.describe('Hai người nhập cùng lúc', () => {
  // Two tabs of one browser share the test store and sync through 'storage' events. This proves the app
  // merges per match instead of overwriting the whole score table. Two real phones sync through Firestore
  // (field-path updateDoc) and cannot be tested here without Firebase.
  test('AC5: hai trận khác nhau được lưu gần như cùng lúc → giữ cả hai', async ({ page, context, errors }) => {
    const s = await seed(page);
    const page2 = await context.newPage();
    const errors2 = [];
    page2.on('pageerror', (e) => errors2.push(String(e)));
    await page2.goto('/?test', { waitUntil: 'domcontentloaded' });

    const { flip } = await openGroupMatch(page, 't01', 't02');
    await page.locator('#sa').fill(flip ? '12' : '21');
    await page.locator('#sb').fill(flip ? '21' : '12');

    await page2.bringToFront();
    await page2.locator('.tab[data-tab="groups"]').click();
    await page2.locator('.seg [data-group="B"]').click();
    const m2 = page2.locator('.match[data-match*="t05"][data-match*="t06"]');
    await m2.click();
    await expect(page2.locator('#sa')).toBeFocused();
    await page2.locator('#sa').fill('21');
    await page2.locator('#sb').fill('9');

    // Both sheets are open at the same time; the second person saves right after the first.
    // (Background tabs pause animations, so the clicks are fired as DOM events.)
    await page.locator('#save').dispatchEvent('click');
    await page2.locator('#save').dispatchEvent('click');
    await page.waitForTimeout(500);

    for (const p of [page, page2]) {
      const st = await getState(p);
      expect(Object.keys(st.scores).sort()).toEqual([matchKey('t01', 't02'), matchKey('t05', 't06')].sort());
    }
    // Both screens show both results without reloading.
    await page2.locator('.tab[data-tab="home"]').click();
    await expect(page2.locator('.recent')).toHaveCount(2);
    await page.bringToFront();
    await tab(page, 'home');
    await expect(page.locator('.recent')).toHaveCount(2);
    // The other tab's screen updates live when it is not editing.
    await enterGroupScore(page, 't09', 't10', 21, 3);
    await expect(page2.locator('.recent')).toHaveCount(3);
    expect(errors).toEqual([]);
    expect(errors2).toEqual([]);
  });
});

test.describe('Mất mạng', () => {
  // Test mode has no server, so "tự gửi khi có mạng lại" cannot be judged here (needs Firebase).
  // Checked: the app tells the user it is offline, entering still works and the score stays on the device.
  test('AC6: mất mạng → báo rõ, điểm vẫn lưu trên máy; có mạng lại → báo', async ({ page, context, errors }) => {
    const s = await seed(page);
    await context.setOffline(true);
    await expect(page.locator('#mode')).toHaveClass(/off/);
    await expect(page.locator('#mode')).toHaveText('Mất mạng');
    await expect(page.locator('#mode')).toHaveAttribute('title', /tự gửi khi có mạng/);
    await expect(page.locator('#toast')).toContainText('Mất mạng');

    await enterGroupScore(page, 't01', 't02', 21, 11);
    await expect(page.locator('#toast')).toContainText('Đã lưu');
    expect((await getState(page)).scores[matchKey('t01', 't02')]).toMatchObject({ s1: 21, s2: 11 });
    await noSideScroll(page);

    await context.setOffline(false);
    await expect(page.locator('#mode')).toHaveText('Chế độ thử');
    await expect(page.locator('#toast')).toContainText('Đã có mạng');
    // The score entered offline is still there after reopening the app.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await tab(page, 'home');
    await expect(page.locator('.recent').first()).toContainText(label(s, 't01'));
    expect(errors).toEqual([]);
  });
});
