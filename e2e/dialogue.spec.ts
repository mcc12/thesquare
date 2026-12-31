import { expect, test } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, pressButton, saveScreenshot, waitForFrames, watchErrors } from './support';

test('what is learned in one loop unlocks something to say in the next', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const warn = 'Someone was at your truck while you were away.';
  const button = (label: string) => page.evaluate((name) => window.testHook!.buttonCentre(name), label);

  // Tapping someone talks to them.
  await page.evaluate(() => {
    window.testHook!.walkTo('truck-side');
    window.testHook!.skipTo('23:10');
  });
  await waitForFrames(page);
  await expect.poll(() => page.evaluate(() => window.testHook!.headOf('eddie'))).not.toBeNull();
  const eddie = (await page.evaluate(() => window.testHook!.headOf('eddie')))!;
  const canvas = page.locator('canvas');
  await (isMobile ? canvas.tap({ position: eddie }) : canvas.click({ position: eddie }));
  await expect.poll(() => button('Goodbye')).not.toBeNull();
  await saveScreenshot(page, testInfo, 'talking-loop-1');
  expect(await button(warn)).toBeNull();

  // Time stands still while talking.
  const clock = await page.evaluate(() => window.testHook!.clock());
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.testHook!.clock())).toBe(clock);

  await pressButton(page, 'Goodbye', isMobile);
  await page.evaluate(() => {
    window.testHook!.walkTo('alley-mouth');
    window.testHook!.skipTo('23:20');
    window.testHook!.finishLoop();
  });
  await pressButton(page, 'Wind the watch', isMobile);

  await page.evaluate(() => {
    window.testHook!.walkTo('truck-side');
    window.testHook!.skipTo('23:10');
  });
  await pressButton(page, 'Talk to Eddie', isMobile);
  await saveScreenshot(page, testInfo, 'talking-loop-2');
  await pressButton(page, warn, isMobile);
  await saveScreenshot(page, testInfo, 'warned');
  await pressButton(page, 'Goodbye', isMobile);
  expect(await button('Goodbye')).toBeNull();
  expect(errors).toEqual([]);
});
