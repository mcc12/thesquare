import { defineConfig, devices } from '@playwright/test';

// Apart from `npm run preview`, so the tests never reuse a build without their hook.
const port = 4183;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  // Without a GPU the block is drawn in software, at a few frames a second.
  timeout: 90_000,
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'en-GB',
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'phone-landscape', use: { ...devices['Pixel 7 landscape'] } },
  ],
  webServer: {
    command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
