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

  // Tứ kết: 22–20 không hợp lệ (không deuce)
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
