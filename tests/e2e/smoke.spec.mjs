import { test, expect } from '@playwright/test';

// Collect console errors; fonts/CDN failures from the sandbox network are not app bugs.
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function noSideScroll(page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(w, 'trang bị cuộn ngang').toBeLessThanOrEqual(1);
}

async function makeTestData(page) {
  await page.locator('.tab[data-tab="teams"]').click();
  await page.locator('[data-test-data]').click();
  await page.locator('#cw').fill('XOA');
  await page.locator('#yes').click();
  await expect(page.locator('#toast')).toContainText('17 đội');
}

test('mở app ở chế độ thử, không lỗi, không cuộn ngang', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#mode')).toHaveText('Chế độ thử');
  for (const tab of ['home', 'groups', 'bracket', 'teams']) {
    await page.locator(`.tab[data-tab="${tab}"]`).click();
    await noSideScroll(page);
  }
  expect(errors).toEqual([]);
});

test('AC1 + AC2: nhập điểm hợp lệ và không hợp lệ', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await makeTestData(page);
  await page.locator('.tab[data-tab="groups"]').click();
  await page.locator('[data-group="A"]').click();
  await page.locator('.match[data-match]').first().click();
  await expect(page.locator('#sa')).toBeFocused(); // autofocus fires 50 ms after opening

  await page.locator('#sa').fill('21');
  await page.locator('#sb').fill('21');
  await page.locator('#save').click();
  await expect(page.locator('#err')).not.toBeEmpty();

  await page.locator('#sb').fill('15');
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('Đã lưu');
  await expect(page.locator('.match.done').first()).toContainText('21–15');
  await expect(page.locator('table.st tbody tr').first().locator('td.pts')).toHaveText('1');
  await noSideScroll(page);
  expect(errors).toEqual([]);
});
