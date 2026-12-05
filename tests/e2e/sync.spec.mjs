import { test, expect } from '@playwright/test';

// Sync/robustness tests (BUG-R3, R16, R22). Never touches Firebase: either ?test mode, or every
// request to a non-localhost host is aborted and service workers are blocked.

test('R16: bấm tab ngay khi vừa mở (chế độ thử) không lỗi', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?test', { waitUntil: 'commit' });
  for (const tab of ['groups', 'bracket', 'teams', 'home', 'groups']) {
    await page.locator(`.tab[data-tab="${tab}"]`).click({ timeout: 5000 });
  }
  await expect(page.locator('#mode')).toHaveText('Chế độ thử');
  await expect(page.locator('.tab.active')).toHaveAttribute('data-tab', 'groups');
  expect(errors).toEqual([]);
});

test('R22: kho dữ liệu thử chép sâu giá trị khi update/log', async ({ page }) => {
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  const r = await page.evaluate(async () => {
    const { createStore } = await import('/js/store.js');
    const s = await createStore();
    const val = { p1: 'x', inner: { n: 1 } };
    await s.update({ 'teams.ZZ': val });
    val.inner.n = 2; // caller mutates its object after saving
    const entry = { text: 't', prev: { inner: { n: 1 } } };
    await s.log(entry);
    entry.prev.inner.n = 3;
    let st; let lg;
    s.subscribe((x) => { st = x; })();
    s.subscribeLog((x) => { lg = x; })();
    let pending;
    s.subscribePending((p) => { pending = p; })();
    return { n: st.teams.ZZ.inner.n, prevN: lg[0].prev.inner.n, pending };
  });
  expect(r).toEqual({ n: 1, prevN: 1, pending: false });
});

test.describe('không có mạng tới Firebase (chế độ thật)', () => {
  test.use({ serviceWorkers: 'block' });

  test('R3 + R16: không tự chuyển chế độ thử, báo chặn có nút Thử lại; bấm sớm không lỗi', async ({ page }) => {
    const errors = [];
    const outside = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // Abort every request leaving localhost (Firebase SDK, Firestore, fonts), after a short delay
    // so we can click while the app is still loading.
    await page.route((url) => url.hostname !== 'localhost', async (route) => {
      outside.push(route.request().url());
      await new Promise((r) => setTimeout(r, 1500));
      await route.abort();
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    // Clicks before the store exists must not throw.
    for (const tab of ['groups', 'bracket', 'teams', 'home']) await page.locator(`.tab[data-tab="${tab}"]`).click();
    await expect(page.locator('#view')).toContainText('Chưa kết nối được dữ liệu giải', { timeout: 10000 });
    await expect(page.locator('#mode')).not.toHaveText('Chế độ thử');
    await expect(page.locator('.banner')).toHaveCount(0);
    for (const tab of ['groups', 'teams']) await page.locator(`.tab[data-tab="${tab}"]`).click();
    await expect(page.locator('#view')).toContainText('Chưa kết nối được dữ liệu giải');
    const sideScroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sideScroll).toBeLessThanOrEqual(1);
    const retry = page.locator('[data-retry]');
    await expect(retry).toHaveText('Thử lại');
    await Promise.all([page.waitForEvent('load'), retry.click()]);
    expect(errors).toEqual([]);
    expect(outside.some((u) => u.includes('firebasejs'))).toBe(true);
  });
});
