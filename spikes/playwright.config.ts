import { fileURLToPath } from 'node:url';

import { defineConfig, devices } from '@playwright/test';

const port = 5174;

/** Runs dev-only spikes against the Vite dev server, apart from the game's own browser tests. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../test-results/spikes',
  reporter: 'list',
  timeout: 90_000,
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    url: `http://localhost:${port}/spikes/pixi3d/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
