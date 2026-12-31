import { test } from '@playwright/test';

import { openGame } from './support';

test.use({ viewport: { width: 1280, height: 720 }, channel: 'chromium', launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] } });

test('lamps', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => window.testHook!.walkTo('street-east'));
  await page.waitForTimeout(25000);
  await page.screenshot({ path: 'test-results/lamps.png' });
});
