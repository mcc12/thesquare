import { expect, test } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, pressButton, saveScreenshot, watchErrors } from './support';

test('the notebook lists what was observed by time and by person', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    window.testHook!.walkTo('phone');
    window.testHook!.skipTo('23:30');
  });
  expect(await page.evaluate(() => window.testHook!.notes())).toBeGreaterThan(0);

  await pressButton(page, 'notebook', isMobile);
  await saveScreenshot(page, testInfo, 'notebook-by-time');
  await pressButton(page, 'By person', isMobile);
  await saveScreenshot(page, testInfo, 'notebook-by-person');
  await pressButton(page, 'Close', isMobile);
  await pressButton(page, 'pause', isMobile);
  await saveScreenshot(page, testInfo, 'pause-menu');
  expect(errors).toEqual([]);
});

test('a game saved in a slot can be loaded, and reopening carries on from it', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const loopNumber = () => page.evaluate(() => window.testHook!.loopNumber());
  const saved = 'Slot 1\nDetective · Last Call · loop 1';

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'Save game', isMobile);
  await pressButton(page, 'Slot 1\nEmpty', isMobile);
  await saveScreenshot(page, testInfo, 'saved');
  await pressButton(page, 'Back', isMobile);
  await pressButton(page, 'Wind the watch', isMobile);
  await pressButton(page, 'Wind the watch', isMobile);
  expect(await loopNumber()).toBe(2);

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'Load game', isMobile);
  await saveScreenshot(page, testInfo, 'load');
  await pressButton(page, saved, isMobile);
  await pressButton(page, 'Load', isMobile);
  expect(await loopNumber()).toBe(1);

  await page.reload();
  await openGame(page);
  expect(await loopNumber()).toBe(1);
  expect(errors).toEqual([]);
});
