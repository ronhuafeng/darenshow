import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const SERVER_PORT = 4174;
const desktop = devices['Desktop Chrome'];
const phone = devices['Pixel 7'];
/** 演示模式是静态文件；服务端模式有登录、后台任务和助手。 */
const demo = { baseURL: `http://127.0.0.1:${PORT}` };
const server = { baseURL: `http://127.0.0.1:${SERVER_PORT}` };

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testMatch: 'studio.spec.ts',
      use: { ...desktop, ...demo },
    },
    { name: 'phone', testMatch: 'studio.spec.ts', use: { ...phone, ...demo } },
    {
      name: 'server',
      testMatch: 'server.spec.ts',
      use: { ...desktop, ...server },
    },
    {
      name: 'server-phone',
      testMatch: 'server.spec.ts',
      use: { ...phone, ...server },
    },
  ],
  webServer: [
    {
      command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node tests/browser/serve.ts',
      env: { PORT: String(SERVER_PORT) },
      port: SERVER_PORT,
    },
  ],
});
