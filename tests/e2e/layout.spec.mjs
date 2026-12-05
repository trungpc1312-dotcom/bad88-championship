// AC16 (360/390px layout: no sideways scroll, no clipped text, tap targets ≥ 40px) and AC17 (no console errors).
import { test, expect, seed, tab, tapEl, openApp, makeTestData, enterGroupScore, enterKoScore, smallTargets, clippedText, sheetSideScroll, noSideScroll, allGroupScores, sc, KEY, SHOW_BUGS } from './helpers.mjs';
import { seedState } from '../../js/seed.js';

// Real players, paired longest short name with longest, and put in the qualifying places (order 1 and 2)
// so the longest team names reach the bracket, the champion card and the score sheets.
function longTeams() {
  const pl = seedState().players;
  const len = (id) => (pl[id].short || pl[id].name).length;
  const l1 = Object.keys(pl).filter((k) => pl[k].list === 1).sort((a, b) => len(b) - len(a));
  const l2 = Object.keys(pl).filter((k) => pl[k].list === 2).sort((a, b) => len(b) - len(a));
  const slots = [['A', 1], ['B', 1], ['C', 1], ['D', 1], ['A', 2], ['B', 2], ['C', 2], ['D', 2], ['A', 3], ['B', 3], ['C', 3], ['D', 3], ['A', 4], ['B', 4], ['C', 4], ['D', 4], ['D', 5]];
  const teams = {};
  const ids = { A: ['t01', 't02', 't03', 't04'], B: ['t05', 't06', 't07', 't08'], C: ['t09', 't10', 't11', 't12'], D: ['t13', 't14', 't15', 't16', 't17'] };
  slots.forEach(([g, o], i) => { teams[ids[g][o - 1]] = { p1: l1[i], p2: l2[i], group: g, order: o }; });
  return teams;
}

// Some group matches missing (tentative bracket), or everything played up to a champion.
async function seedTournament(page, { finished = false } = {}) {
  const all = allGroupScores();
  const scores = finished ? all : Object.fromEntries(Object.entries(all).filter(([k]) => !['t07_t08', 't15_t17', 't16_t17'].includes(k)));
  const ko = finished ? {
    QF1: { score: { a: 21, b: 15, at: 1 } }, QF2: { score: { a: 19, b: 21, at: 2 } }, QF3: { score: { a: 21, b: 18, at: 3 } }, QF4: { score: { a: 12, b: 21, at: 4 } },
    SF1: { score: { a: 21, b: 18, at: 5 } }, SF2: { score: { a: 16, b: 21, at: 6 } }, F: { score: { a: 21, b: 19, at: 7 } },
  } : {};
  return seed(page, { teams: longTeams(), scores, ko }, [
    { by: 'Người nhập có tên khá dài', text: 'Bảng A: Khôi Nguyên – Ngọc Anh 21–15 Thanh Dương – Phương Nga (trước: 21–19)', path: 'scores.t01_t02', prev: null, at: Date.now() - 60000 },
    { by: '', text: 'Tạo dữ liệu thử (thay toàn bộ đội và điểm)', path: '*', prev: { teams: {}, scores: {}, rankOverride: {}, ko: {} }, at: Date.now() - 120000 },
  ]);
}

// Every screen of the app: the four tabs and each kind of sheet. `check` runs on each.
async function eachScreen(page, check) {
  for (const t of ['home', 'groups', 'bracket', 'teams']) {
    await tab(page, t);
    await check(`tab ${t}`);
    if (t === 'groups') {
      await page.locator('.seg [data-group="D"]').click();
      await check('tab groups (bảng D)');
    }
  }
  const sheet = async (name, open) => {
    await open();
    await expect(page.locator('#sheet')).toBeVisible();
    await page.waitForTimeout(100); // let the new-match autofocus (50 ms) run, as it would for a person
    await check(name);
    await page.keyboard.press('Escape');
    await expect(page.locator('#sheet')).toBeHidden();
  };
  await tab(page, 'groups');
  await page.locator('.seg [data-group="A"]').click();
  await sheet('khung nhập điểm (trận đã có điểm)', () => tapEl(page.locator('.match.done[data-match]').first()));
  await page.locator('.seg [data-group="D"]').click();
  const open = page.locator('.match[data-match]:not(.done)');
  if (await open.count()) await sheet('khung nhập điểm (trận mới)', () => tapEl(open.first()));
  await sheet('khung sửa thứ hạng', () => tapEl(page.locator('[data-rank]')));
  await tab(page, 'bracket');
  await sheet('khung tứ kết', () => tapEl(page.locator('.bcard[data-ko="QF1"]')));
  await sheet('khung chung kết', () => tapEl(page.locator('.bcard[data-ko="F"]')));
  await tab(page, 'teams');
  await sheet('khung thêm đội', () => tapEl(page.locator('[data-add-team]')));
  await sheet('khung sửa đội', () => tapEl(page.locator('[data-edit-team]').first()));
  await sheet('khung sửa VĐV', () => tapEl(page.locator('[data-player]').first()));
  await sheet('khung xác nhận XOA', () => tapEl(page.locator('[data-reset]')));
  await sheet('khung lịch sử', () => tapEl(page.locator('[data-history]')));
  await sheet('khung cài đặt', () => page.locator('[data-settings]').click());
}

// Tap targets already reported as bugs (separate test.fail tests below), so the sweep keeps guarding the rest.
const KNOWN_SMALL = [
  /^button\.gear\[/, /^button\.icon-btn\[/, // BUG-T7
  /^button\.btn\[Khôi phục\]/, // BUG-T9
  /^button\.linkish\[/, // BUG-T10 player names in the Teams tab
];

for (const finished of [false, true]) {
  const phase = finished ? 'giải đã xong (có Vô địch)' : 'đang đá vòng bảng (tứ kết tạm)';
  test.describe(`AC16 · ${phase}`, () => {
    test('không cuộn ngang ở mọi tab và mọi khung', async ({ page, errors }) => {
      await seedTournament(page, { finished });
      const bad = [];
      await eachScreen(page, async (name) => {
        const doc = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const sh = await sheetSideScroll(page);
        if (doc > 1 || sh > 1) bad.push(`${name}: trang ${doc}px, khung ${sh}px`);
      });
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('chữ không bị cắt mất thông tin ở mọi tab và mọi khung', async ({ page, errors }) => {
      await seedTournament(page, { finished });
      const bad = [];
      await eachScreen(page, async (name) => { for (const c of await clippedText(page)) bad.push(`${name}: ${c}`); });
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('nút/ô nhập đủ lớn để bấm (≥ 40px), trừ các lỗi đã ghi riêng', async ({ page, errors }) => {
      await seedTournament(page, { finished });
      const bad = [];
      await eachScreen(page, async (name) => {
        for (const t of await smallTargets(page)) if (!KNOWN_SMALL.some((re) => re.test(t))) bad.push(`${name}: ${t}`);
      });
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('AC16 · nút nhỏ hơn 40px', () => {
  // BUG-T7: header gear button and the team edit / rank ▲▼ icon buttons are 38×38px.
  test('nút bánh răng, nút sửa đội, nút ▲▼ sửa thứ hạng ≥ 40px', async ({ page }) => {
    test.fail(!SHOW_BUGS, 'BUG-T7: .gear và .icon-btn 38×38px');
    await seedTournament(page);
    await tab(page, 'teams');
    const s1 = (await smallTargets(page)).filter((t) => /gear|icon-btn/.test(t));
    await tab(page, 'groups');
    await tapEl(page.locator('[data-rank]'));
    const s2 = (await smallTargets(page)).filter((t) => /icon-btn/.test(t));
    expect([...s1, ...s2]).toEqual([]);
  });

  // BUG-T8 (fixed): the quick "21"/"15" buttons under each score box were about 34×30px, right next to the score inputs.
  test('nút nhập nhanh "21"/"15" trong khung nhập điểm ≥ 40px', async ({ page }) => {
    await seedTournament(page, { finished: true });
    const quick = async (name) => {
      await expect(page.locator('#sheet [data-q]').first()).toBeVisible();
      await page.waitForTimeout(250); // sheet slide-up animation (.18 s) gives sub-pixel sizes until it ends
      const sizes = await page.locator('#sheet [data-q]:not([disabled])').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect()).map((r) => [r.width, r.height]));
      expect(sizes.length, name).toBeGreaterThan(1);
      for (const [w, h] of sizes) expect(Math.min(w, h), `${name}: nút nhập nhanh ${Math.round(w)}x${Math.round(h)}`).toBeGreaterThanOrEqual(39.5);
      expect((await smallTargets(page)).filter((t) => /\[(21|15)\]/.test(t)), name).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.locator('#sheet')).toBeHidden();
    };
    await tab(page, 'groups');
    await tapEl(page.locator('.match[data-match]').first());
    await quick('vòng bảng');
    await tab(page, 'bracket');
    await tapEl(page.locator('.bcard[data-ko="QF1"]'));
    await quick('tứ kết');
    await tapEl(page.locator('.bcard[data-ko="F"]'));
    await quick('chung kết (3 set)');
  });

  // BUG-T9: "Khôi phục" buttons in the history sheet are about 30px tall.
  test('nút "Khôi phục" trong Lịch sử ≥ 40px', async ({ page }) => {
    test.fail(!SHOW_BUGS, 'BUG-T9: nút Khôi phục cao khoảng 30px');
    await seedTournament(page);
    await tapEl(page.locator('[data-history]'));
    expect((await smallTargets(page)).filter((t) => /Khôi phục/.test(t))).toEqual([]);
  });

  // BUG-T10: player names in the Teams tab are buttons (open the edit sheet) only 20px tall, stacked 28px apart.
  test('tên VĐV trong tab Đội (bấm để sửa) ≥ 40px', async ({ page }) => {
    test.fail(!SHOW_BUGS, 'BUG-T10: nút tên VĐV cao 20px');
    await seedTournament(page);
    await tab(page, 'teams');
    expect((await smallTargets(page)).filter((t) => /linkish/.test(t))).toEqual([]);
  });
});

// BUG-T11 (fixed): at ≤380px the header status pill got font-size 0, so "Mất mạng" (and "Chờ gửi", "Lỗi kết nối",
// "Chưa kết nối") was reduced to a dot; offline was only an orange blinking dot, the same orange as the normal demo dot.
// Normal states ("Chế độ thử", "Trực tiếp") may stay a compact dot on small phones.
test('AC16/AC6: ở 360px vẫn đọc được chữ trạng thái "Mất mạng" trên đầu trang', async ({ page, context }) => {
  await openApp(page);
  await context.setOffline(true);
  await expect(page.locator('#mode')).toHaveText('Mất mạng');
  const fs = await page.locator('#mode').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(fs, 'cỡ chữ của nhãn trạng thái').toBeGreaterThanOrEqual(10);
  await noSideScroll(page);
  await context.setOffline(false);
  await expect(page.locator('#mode')).toHaveText('Chế độ thử');
});

// Every warning state of the pill, with its longest text: readable, whole, inside the header, no sideways scroll.
// (Test mode has no server, so "Chờ gửi"/"Lỗi kết nối"/"Chưa kết nối" are shown by setting the pill's class.)
test('AC16/AC6: nhãn trạng thái cảnh báo đọc được và không tràn đầu trang ở 360/390px', async ({ page }) => {
  await openApp(page);
  const states = [['off', 'Mất mạng'], ['pending', 'Chờ gửi'], ['err', 'Lỗi kết nối'], ['err', 'Chưa kết nối'], ['wait', 'Đang tải']];
  for (const [cls, text] of states) {
    const r = await page.evaluate(([c, t]) => {
      const m = document.getElementById('mode');
      m.className = `mode ${c}`;
      m.textContent = t;
      const mr = m.getBoundingClientRect();
      return {
        fs: parseFloat(getComputedStyle(m).fontSize),
        cut: m.scrollWidth > m.clientWidth + 1,
        overlapsBrand: mr.left < document.querySelector('.brand').getBoundingClientRect().right,
        overlapsGear: mr.right > document.querySelector('.gear').getBoundingClientRect().left,
        side: document.documentElement.scrollWidth - window.innerWidth,
      };
    }, [cls, text]);
    expect(r.fs, `${text}: cỡ chữ`).toBeGreaterThanOrEqual(10);
    expect(r, text).toMatchObject({ cut: false, overlapsBrand: false, overlapsGear: false });
    expect(r.side, `${text}: cuộn ngang`).toBeLessThanOrEqual(1);
  }
});

// BUG-T12 (fixed): a new-match score sheet focused #sa 50 ms after opening without checking it still existed. If the
// sheet was closed and another sheet (no #sa) opened within those 50 ms, an uncaught TypeError was thrown.
test('AC17: đóng khung nhập điểm rồi mở khung khác thật nhanh không gây lỗi console', async ({ page, errors }) => {
  await seed(page);
  await tab(page, 'groups');
  await page.evaluate(() => {
    document.querySelector('.match[data-match]:not(.done)').click();
    document.querySelector('#sheet [data-close]').click();
    document.querySelector('[data-settings]').click();
  });
  await page.waitForTimeout(200);
  await expect(page.locator('#sheet h3')).toHaveText('Cài đặt');
  expect(errors).toEqual([]);
});

test('AC17: các luồng chính không có lỗi console', async ({ page, errors }) => {
  await openApp(page);
  await makeTestData(page);
  // A few scores through the UI, the rest seeded, then knockout, rank, history, settings, themes, reset.
  const st = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const ids = Object.keys(st.teams).filter((id) => st.teams[id].group === 'A').sort((a, b) => st.teams[a].order - st.teams[b].order);
  await tab(page, 'groups');
  for (let i = 0; i < 3; i++) {
    await tapEl(page.locator('.match[data-match]:not(.done)').first());
    await expect(page.locator('#sa')).toBeFocused();
    await page.locator('[data-q="sa"]').click();
    await page.locator('#sb').fill(String(10 + i));
    await page.locator('#save').click();
    await expect(page.locator('#sheet')).toBeHidden();
  }
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k));
    const byG = {};
    for (const [id, t] of Object.entries(s.teams)) (byG[t.group] ??= []).push(id);
    for (const ids of Object.values(byG)) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]];
      s.scores[`${a}_${b}`] ??= { s1: 21, s2: 5 + j, at: 1, by: 'seed' };
    }
    localStorage.setItem(k, JSON.stringify(s));
  }, KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  for (const q of ['QF1', 'QF2', 'QF3', 'QF4']) await enterKoScore(page, q, 21, 13);
  await tab(page, 'groups');
  await tapEl(page.locator('[data-rank]'));
  await page.locator('[data-mv="0|1"]').click();
  await page.locator('#save').click();
  await tab(page, 'home');
  await tapEl(page.locator('[data-history]'));
  await tapEl(page.locator('[data-restore]').first());
  await page.locator('#yes').click();
  await page.locator('[data-settings]').click();
  for (const id of await page.locator('[data-theme-id]').evaluateAll((b) => b.map((x) => x.dataset.themeId))) {
    await page.locator(`[data-theme-id="${id}"]`).click();
  }
  await page.locator('#set-name').fill('Trung');
  await page.locator('#set-name').blur();
  await page.keyboard.press('Escape');
  // Wide bracket view: skipped on emulated iPhone Safari, where resizing a mobile WebKit page to 900px
  // leaves fixed elements outside the viewport (an emulation artefact, not a real-phone layout).
  if (test.info().project.name !== 'iphone-safari') {
    await page.setViewportSize({ width: 900, height: 800 });
    await tab(page, 'bracket');
    await expect(page.locator('.bk')).toBeVisible();
    await page.setViewportSize({ width: 360, height: 780 });
  }
  await tab(page, 'teams');
  await tapEl(page.locator('[data-reset]'));
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toHaveText('Đã xóa');
  for (const t of ['home', 'groups', 'bracket', 'teams']) await tab(page, t);
  expect(errors).toEqual([]);
});
