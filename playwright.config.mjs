import { defineConfig, devices } from '@playwright/test';

// CHROME_PATH lets sandboxes without Playwright's browser download use a system Chrome.
const PORT = process.env.PW_PORT || 8123;
const exe = process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {};
const phone = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', ...exe },
  webServer: { command: `python3 -m http.server ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: true, stderr: 'ignore' },
  projects: [
    { name: 'android-360', use: { ...devices['Desktop Chrome'], ...phone(360, 780), ...exe } },
    { name: 'iphone-390', use: { ...devices['Desktop Chrome'], ...phone(390, 844), ...exe } },
    ...(process.env.CI ? [{ name: 'iphone-safari', use: { ...devices['iPhone 13'] } }] : []),
  ],
});
