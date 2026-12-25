import { defineConfig, devices } from '@playwright/test';
import { env } from './src/config/env.js';
import { timeouts } from './src/test-data/commonData.js';

export default defineConfig({
  testDir: './tests',
  timeout: timeouts.test,
  expect: { timeout: timeouts.expect },
  fullyParallel: false,
  workers: 1, // Dev/STG dùng chung: tránh dồn request đăng nhập (giới hạn tần suất / khoá tài khoản)
  retries: 1, // Rule 05 - Giai đoạn 6: retry 1 lần duy nhất, bật trace khi retry
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: env.baseUrl,
    httpCredentials: env.basicAuthUser
      ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' }
      : undefined,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ignoreHTTPSErrors: false,
  },
  projects: [
    { name: 'ui', testMatch: /tests\/ui\/.*\.spec\.js/, use: { ...devices['Desktop Chrome'] } },
    { name: 'e2e', testMatch: /tests\/e2e\/.*\.spec\.js/, retries: 0, use: { ...devices['Desktop Chrome'] } }, // vòng đời tạo-tìm-sửa-xóa: không retry để tránh nhân đôi dữ liệu
    { name: 'api', testMatch: /tests\/api\/.*\.spec\.js/, retries: 0, timeout: 120000 }, // retry làm gửi lại hàng loạt login -> dễ bị 429
  ],
});
