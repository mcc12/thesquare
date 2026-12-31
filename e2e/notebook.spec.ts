import { expect, test } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, pressButton, saveScreenshot, waitForFrames, watchErrors } from './support';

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
  await pressButton(page, 'pin-1', isMobile);
  await pressButton(page, 'strike-1', isMobile);
  await saveScreenshot(page, testInfo, 'notebook-marked');
  await pressButton(page, 'By person', isMobile);
  await saveScreenshot(page, testInfo, 'notebook-by-person');
  await pressButton(page, 'Close', isMobile);
  await pressButton(page, 'pause', isMobile);
  await saveScreenshot(page, testInfo, 'pause-menu');
  expect(errors).toEqual([]);
});

test('a new clue is announced once, out of the way of menus', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const notice = () => page.evaluate(() => window.testHook!.notice());

  // The note in the detective's pocket, read on arriving.
  await expect.poll(notice).toContain('Flynn');
  await saveScreenshot(page, testInfo, 'notice');
  await pressButton(page, 'pause', isMobile);
  expect(await notice()).toBeNull();

  // The next loop reads it again, but it is already known.
  await pressButton(page, 'Wind the watch', isMobile);
  await pressButton(page, 'Wind the watch', isMobile);
  await page.evaluate(() => window.testHook!.skipTo('23:01'));
  await waitForFrames(page);
  expect(await notice()).toBeNull();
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
