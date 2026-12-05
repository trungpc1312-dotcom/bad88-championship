import { test, expect } from '@playwright/test';

// Lịch sử (khôi phục đúng mục, XOA cho mục toàn bộ) và kiểm tra đội lúc lưu (BUG-R4, R9, R10, R17).

const KEY = 'bad88-test-bad88-2026';

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function makeTestData(page) {
  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator('[data-test-data]').click();
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('17 đội');
}

const readState = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

// "Điện thoại khác": một trang khác cùng trình duyệt ghi thẳng vào kho; trang chính nhận qua sự kiện 'storage'.
async function otherPhoneWrite(context, mutate) {
  const p2 = await context.newPage();
  await p2.goto('/?test', { waitUntil: 'domcontentloaded' });
  await p2.evaluate(({ k, fn }) => {
    const s = JSON.parse(localStorage.getItem(k));
    new Function('s', fn)(s);
    localStorage.setItem(k, JSON.stringify(s));
  }, { k: KEY, fn: mutate });
  await p2.close();
}

async function enterScore(page, group, index, a, b) {
  await page.locator('.tab[data-tab="groups"]').click();
  await page.locator(`[data-group="${group}"]`).click();
  const m = page.locator('.match[data-match]').nth(index);
  const empty = !(await m.evaluate((b) => b.classList.contains('done')));
  await m.click();
  // A new match focuses the first box 50 ms after opening; wait, or that focus can land in the middle of
  // filling #sb and the typed digits go to #sa instead (flaky "Nhập đủ điểm hai đội").
  if (empty) await expect(page.locator('#sa')).toBeFocused();
  await page.locator('#sa').fill(String(a));
  await page.locator('#sb').fill(String(b));
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu');
}

async function deleteTeam(page, id) {
  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator(`[data-edit-team="${id}"]`).click();
  await page.locator('#del').click();
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã xóa đội');
}

test('R4: khôi phục đúng mục đã bấm dù máy khác vừa ghi thêm lịch sử', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  await enterScore(page, 'A', 0, 21, 15);
  await enterScore(page, 'A', 1, 21, 10);

  await page.locator('.tab[data-tab="home"]').click();
  await page.locator('[data-history]').click();
  await expect(page.locator('.log').first()).toContainText('21–10');

  // Máy khác nhập điểm bảng B trong lúc sheet Lịch sử đang mở.
  const p2 = await context.newPage();
  await p2.goto('/?test', { waitUntil: 'domcontentloaded' });
  await enterScore(p2, 'B', 0, 21, 5);
  await p2.close();
  await page.waitForTimeout(400);

  // Bấm Khôi phục ở mục trên cùng đang hiển thị (trận A thứ 2, 21–10).
  await page.locator('[data-restore]').first().click();
  await expect(page.locator('.sheet-panel .sub')).toContainText('Bảng A');
  await expect(page.locator('.sheet-panel .sub')).toContainText('21–10');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');

  await page.locator('.tab[data-tab="groups"]').click();
  await page.locator('[data-group="A"]').click();
  await expect(page.locator('.match.done')).toHaveCount(1);
  await expect(page.locator('.match.done')).toContainText('21–15');
  await page.locator('[data-group="B"]').click();
  await expect(page.locator('.match.done')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('R10: khôi phục mục "Tạo dữ liệu thử" phải gõ XOA', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  await page.locator('.stack [data-history]').click();
  await page.locator('.log', { hasText: 'Tạo dữ liệu thử' }).locator('[data-restore]').click();
  await expect(page.locator('#cw')).toBeVisible();
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('XOA');
  expect(Object.keys((await readState(page)).teams).length).toBe(17);

  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');
  expect(Object.keys((await readState(page)).teams).length).toBe(0);
  expect(errors).toEqual([]);
});

test('R9: bảng A đã đủ 4 đội thì không thêm/chuyển đội vào được', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  const s0 = await readState(page);
  const freed = s0.teams.t17; // bảng D
  await deleteTeam(page, 't17');

  await page.locator('[data-add-team]').click();
  await page.locator('#p1').selectOption(freed.p1);
  await page.locator('#p2').selectOption(freed.p2);
  await page.locator('#grp').selectOption('A');
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('Bảng A');
  await expect(page.locator('#sheet')).toBeVisible();
  expect(Object.keys((await readState(page)).teams).length).toBe(16);
  await page.locator('.sheet-panel [data-close]').click();

  // Chuyển một đội bảng B sang A cũng bị chặn; giữ nguyên bảng A thì lưu được.
  await page.locator('[data-edit-team="t05"]').click();
  await page.locator('#grp').selectOption('A');
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('Bảng A');
  expect((await readState(page)).teams.t05.group).toBe('B');
  await page.locator('.sheet-panel [data-close]').click();

  await page.locator('[data-edit-team="t01"]').click();
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu đội');
  expect(errors).toEqual([]);
});

test('R9: không thêm đội thứ 18 khi máy khác vừa thêm đội', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  const freed = (await readState(page)).teams.t17;
  await deleteTeam(page, 't17');

  await page.locator('[data-add-team]').click();
  await page.locator('#p1').selectOption(freed.p1);
  await page.locator('#p2').selectOption(freed.p2);
  await page.locator('#grp').selectOption('D');
  await otherPhoneWrite(context, `s.teams.t99 = { p1: '${freed.p1}', p2: '${freed.p2}', group: 'D', order: 5 };`);
  await page.waitForTimeout(300);
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('17');
  const s = await readState(page);
  expect(s.teams.t99).toBeTruthy();
  expect(Object.keys(s.teams).length).toBe(17);
  expect(errors).toEqual([]);
});

test('R9: không dùng lại VĐV đã ở đội khác (máy khác vừa xếp)', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  const s0 = await readState(page);
  const freed = s0.teams.t17;
  await deleteTeam(page, 't17');

  await page.locator('[data-edit-team="t01"]').click();
  await page.locator('#p1').selectOption(freed.p1);
  await otherPhoneWrite(context, `s.teams.t99 = { p1: '${freed.p1}', p2: '${freed.p2}', group: 'D', order: 5 };`);
  await page.waitForTimeout(300);
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('đội khác');
  expect((await readState(page)).teams.t01.p1).toBe(s0.teams.t01.p1);
  expect(errors).toEqual([]);
});

test('R17: xóa đội thì bỏ lựa chọn tay ở nhánh đấu, khôi phục trả lại', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);

  await page.locator('.tab[data-tab="bracket"]').click();
  await page.locator('[data-ko="QF1"]').click();
  // t11 = C3 (chưa vào tứ kết nào): BUG-R2 chặn chọn đội đang ở trận tứ kết khác.
  await page.locator('#oa').selectOption('t11');
  await page.locator('#teams').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu đội');
  expect((await readState(page)).ko.QF1.a).toBe('t11');

  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator('[data-edit-team="t11"]').click();
  await page.locator('#del').click();
  await expect(page.locator('.sheet-panel .sub')).toContainText('lựa chọn tay');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã xóa đội');
  expect((await readState(page)).ko?.QF1?.a).toBeUndefined();

  await page.locator('.tab[data-tab="bracket"]').click();
  await expect(page.locator('[data-ko="QF1"]')).not.toContainText('?');
  await expect(page.locator('[data-ko="QF1"] .nm').first()).toHaveClass(/tmp/);

  // Khôi phục mục xóa đội: đội và lựa chọn tay quay lại.
  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator('.stack [data-history]').click();
  await page.locator('.log', { hasText: 'Xóa đội' }).locator('[data-restore]').click();
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');
  const s = await readState(page);
  expect(s.teams.t11).toBeTruthy();
  expect(s.ko.QF1.a).toBe('t11');
  expect(errors).toEqual([]);
});
