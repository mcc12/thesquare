import { expect, test } from '@playwright/test';

import type { SpikeResults } from './pixi3d/main';

test('@pixi/3d does what the game needs', async ({ page, isMobile }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/spikes/pixi3d/');
  await page.waitForFunction(() => window.spike?.ready === true, undefined, { timeout: 60_000 });
  const results = await page.evaluate(() => window.spike as SpikeResults);

  const press = async (point: { x: number; y: number } | null): Promise<void> => {
    if (!point) return;
    if (isMobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  };
  await press(results.walkerScreen);
  await press(results.groundScreen);
  await page.waitForTimeout(200);
  const tapped = await page.evaluate(() => window.spike.tapped);

  const path = testInfo.outputPath('spike.png');
  await page.screenshot({ path });
  await testInfo.attach('spike', { path, contentType: 'image/png' });
  await testInfo.attach('results', { body: JSON.stringify({ ...results, tapped }, null, 2), contentType: 'application/json' });
  console.log(testInfo.project.name, JSON.stringify({ ...results, tapped }));

  expect(errors).toEqual([]);
  expect(results.clips).toEqual(['idle', 'walk']);
  expect(results).toMatchObject({ partsSwap: true, materialsPerModel: true, crossFade: true, boneMoves: true, pickFigure: 'walker' });
  expect(results.pickGround).toBeLessThan(0.05);
  expect(tapped).toEqual(['walker', 'ground']);
});
