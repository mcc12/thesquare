import { expect, test } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, pressButton, saveScreenshot, watchErrors } from './support';

// Without a GPU the game runs at a few frames a second, so allow it time to get there.
const patient = { timeout: 30_000 };

test('a loop ends on the reset screen, and reloading after winding the watch carries on', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const state = () => page.evaluate(() => ({ loop: window.testHook!.loopNumber(), notes: window.testHook!.notes() }));

  await page.evaluate(() => {
    window.testHook!.walkTo('phone');
    window.testHook!.finishLoop();
  });
  await saveScreenshot(page, testInfo, 'loop-end');
  await pressButton(page, 'Wind the watch', isMobile);
  const saved = await state();
  expect(saved.loop).toBe(2);
  expect(saved.notes).toBeGreaterThan(0);

  await page.reload();
  await openGame(page);
  expect((await state()).loop).toBe(2);
  expect((await state()).notes).toBeGreaterThanOrEqual(saved.notes);
  expect(errors).toEqual([]);
});

test('the watch waits until a chosen time, and the pause menu can end the loop early', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const clock = () => page.evaluate(() => window.testHook!.clock());

  await pressButton(page, 'watch', isMobile);
  await saveScreenshot(page, testInfo, 'wait-menu');
  await pressButton(page, '23:05', isMobile);
  await expect.poll(clock, patient).toBe('23:05');
  await saveScreenshot(page, testInfo, 'waited');

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'Wind the watch', isMobile);
  await saveScreenshot(page, testInfo, 'wind-early');
  await pressButton(page, 'Wind the watch', isMobile);
  expect(await page.evaluate(() => window.testHook!.loopNumber())).toBe(2);
  expect(await clock()).toBe('23:00');
  expect(errors).toEqual([]);
});
