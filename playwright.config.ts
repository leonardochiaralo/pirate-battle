import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
const DEV_PORT = 4175;
const deployedUrl = process.env.E2E_BASE_URL;

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };
const mobile = devices['Pixel 7 landscape'];

export default defineConfig({
  testDir: 'tests',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  snapshotPathTemplate: '{testDir}/visual/baselines/{projectName}/{arg}{ext}',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'en-GB',
    timezoneId: 'UTC',
  },
  projects: [
    { name: 'desktop', testDir: 'tests/e2e', testIgnore: /strictMode|deployed/, use: desktop },
    { name: 'mobile', testDir: 'tests/e2e', testIgnore: /strictMode|deployed/, use: mobile },
    { name: 'visual-desktop', testDir: 'tests/visual', use: { ...desktop, contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'visual-mobile', testDir: 'tests/visual', use: { ...mobile, contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'strict-mode', testDir: 'tests/e2e', testMatch: /strictMode/, use: { ...desktop, baseURL: `http://localhost:${DEV_PORT}` } },
    ...(deployedUrl
      ? [{ name: 'deployed', testDir: 'tests/e2e', testMatch: /deployed/, use: { ...desktop, baseURL: deployedUrl } }]
      : []),
  ],
  webServer: deployedUrl
    ? []
    : [
        { command: 'npm run build:e2e && npm run preview:e2e', url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 120_000 },
        { command: `npx vite --mode e2e --port ${DEV_PORT} --strictPort`, url: `http://localhost:${DEV_PORT}`, reuseExistingServer: false, timeout: 60_000 },
      ],
});
