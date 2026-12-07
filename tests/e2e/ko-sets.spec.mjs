import { test, expect } from '@playwright/test';

// AC2/Q1 (tứ kết chạm 21 không deuce) + AC20 (bán kết/chung kết 3 set chạm 15).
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

const optLabel = (txt) => txt.split(' · ').slice(1).join(' · ').trim();

test('AC2 + AC20: tứ kết chạm 21, bán kết 3 set chạm 15, đội thắng vào chung kết', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  await page.locator('.tab[data-tab="bracket"]').click();

  // BUG-R1: vòng bảng chưa xong -> chưa nhập điểm tứ kết được
  await page.locator('.bcard[data-ko="QF1"]').click();
  await expect(page.locator('.sheet-panel')).toContainText('Chờ xác định đội');
  await expect(page.locator('#sa')).toHaveCount(0);
  // BTC chọn tay hai đội -> nhập được; 22–20 không hợp lệ (không deuce)
  await page.locator('#oa').selectOption({ index: 1 });
  await page.locator('#ob').selectOption({ index: 12 }) // C3: không ở trận tứ kết nào khác;
  await page.locator('#teams').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu đội');
  await page.locator('.bcard[data-ko="QF1"]').click();
  await page.locator('#sa').fill('22');
  await page.locator('#sb').fill('20');
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('đúng 21');
  await page.locator('button[data-close]').click();

  // Bán kết 1: chọn tay hai đội
  await page.locator('.bcard[data-ko="SF1"]').click();
  await page.locator('#oa').selectOption({ index: 1 });
  await page.locator('#ob').selectOption({ index: 5 });
  const teamA = optLabel(await page.locator('#oa option:checked').textContent());
  const teamB = optLabel(await page.locator('#ob option:checked').textContent());
  await page.locator('#teams').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu đội');

  // Nhập 3 set
  await page.locator('.bcard[data-ko="SF1"]').click();
  await expect(page.locator('#s2a')).toBeHidden();
  await page.locator('#s0a').fill('15');
  await page.locator('#s0b').fill('10');
  await page.locator('#s1a').fill('12');
  await page.locator('[data-q="s1b"]').click(); // nút nhanh "15"
  await expect(page.locator('#s1b')).toHaveValue('15');
  await expect(page.locator('#s2a')).toBeVisible(); // 1–1 thì mới có set 3
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('Set 3');
  await page.locator('#s2a').fill('16');
  await page.locator('#s2b').fill('14');
  await page.locator('#save').click();
  await expect(page.locator('#err')).toContainText('đúng 15');
  await page.locator('#s2a').fill('15');
  await page.locator('#s2b').fill('9');
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu');

  // Nhánh đấu hiện tỉ số set 2–1 + điểm từng set, đội thắng vào chung kết
  const sf1 = page.locator('.bcard[data-ko="SF1"]');
  await expect(sf1.locator('.bt').nth(0).locator('b')).toHaveText('2');
  await expect(sf1.locator('.bt').nth(1).locator('b')).toHaveText('1');
  await expect(sf1.locator('.bt').nth(0)).toHaveClass(/win/);
  await expect(sf1.locator('.sets')).toHaveText('15–10 · 12–15 · 15–9');
  await expect(page.locator('.bcard[data-ko="F"] .bt').nth(0)).toContainText(teamA);
  await expect(page.locator('.bcard[data-ko="F"]')).not.toContainText(teamB);

  // Mở lại: điểm từng set được điền sẵn, set 3 hiện
  await sf1.click();
  await expect(page.locator('#s0a')).toHaveValue('15');
  await expect(page.locator('#s2b')).toHaveValue('9');
  // Thắng 2–0 thì set 3 ẩn và không được lưu
  await page.locator('#s1a').fill('15');
  await page.locator('#s1b').fill('8');
  await expect(page.locator('#s2a')).toBeHidden();
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu');
  await expect(sf1.locator('.sets')).toHaveText('15–10 · 15–8');
  await expect(sf1.locator('.bt').nth(0).locator('b')).toHaveText('2');
  await expect(sf1.locator('.bt').nth(1).locator('b')).toHaveText('0');

  const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(w, 'trang bị cuộn ngang').toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('BUG-R1/R2/R5: điểm gắn với đội, chặn chọn trùng, khôi phục đổi đội không mất điểm', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  await page.locator('.tab[data-tab="bracket"]').click();
  const sf1 = page.locator('.bcard[data-ko="SF1"]');

  // Chọn tay hai đội cho BK1 rồi nhập 2–0
  await sf1.click();
  await page.locator('#oa').selectOption({ index: 1 });
  await page.locator('#ob').selectOption({ index: 5 });
  const teamA = optLabel(await page.locator('#oa option:checked').textContent());
  const teamAId = await page.locator('#oa').inputValue();
  await page.locator('#teams').click();
  await sf1.click();
  await page.locator('#s0a').fill('15'); await page.locator('#s0b').fill('10');
  await page.locator('#s1a').fill('15'); await page.locator('#s1b').fill('8');
  await page.locator('#save').click();
  await expect(page.locator('.bcard[data-ko="F"] .bt').nth(0)).toContainText(teamA);

  // BUG-R2: BK2 không được chọn đội đang ở BK1
  await page.locator('.bcard[data-ko="SF2"]').click();
  await page.locator('#oa').selectOption(teamAId);
  await page.locator('#teams').click();
  await expect(page.locator('#perr')).toContainText('Bán kết 1');
  await page.locator('button[data-close]').click();

  // BUG-R1: đổi đội sau khi nhập điểm -> điểm không còn áp dụng, có cảnh báo
  await sf1.click();
  await page.locator('#ob').selectOption({ index: 6 });
  await page.locator('#teams').click();
  await expect(sf1.locator('.ko-stale')).toBeVisible();
  await expect(sf1.locator('.bt.win')).toHaveCount(0);
  await expect(page.locator('.bcard[data-ko="F"]')).not.toContainText(teamA);
  await sf1.click();
  await expect(page.locator('.sheet-panel')).toContainText('Đội đã thay đổi sau khi nhập điểm');
  await expect(page.locator('#clear')).toBeVisible();
  await expect(page.locator('#s0a')).toHaveValue('');
  await page.locator('button[data-close]').click();

  // BUG-R5: khôi phục lần chọn đội đầu tiên chỉ đổi lại đội, điểm vẫn còn
  await page.locator('.tab[data-tab="home"]').click();
  await page.locator('[data-history]').click();
  await page.locator('.log', { hasText: 'đổi đội' }).last().locator('[data-restore]').click();
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('Đã khôi phục');
  const ko = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('bad88-test') && !/log/i.test(x));
    return JSON.parse(localStorage.getItem(k)).ko.SF1;
  });
  expect(ko.score?.sets?.length, 'điểm BK1 vẫn còn sau khi khôi phục').toBe(2);
  expect(errors).toEqual([]);
});
