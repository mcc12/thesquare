import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, saveScreenshot, watchErrors } from './support';

// Without a GPU the game runs at a few frames a second, so allow it time to get there.
const patient = { timeout: 30_000 };

/** The tasks they have taken up this loop, leaving out the gaps where they were idle. */
const tasks = async (page: Page, id: string) =>
  (await page.evaluate((npc) => window.testHook!.npcTasks(npc), id)).filter((task) => task !== null).join(' ');

test('the cast walks about the block', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  const doyle = () => page.evaluate(() => window.testHook!.npcPosition('doyle')!);
  // He arrives with the first tick of the new game.
  await expect.poll(doyle).not.toBeNull();
  const before = await doyle();

  // Doyle starts the night walking his beat.
  await expect.poll(async () => Math.abs((await doyle()).x - before.x), patient).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('Doyle breaks off to move along a detective in the alley, then goes back to his watch', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);

  await page.evaluate(() => {
    window.testHook!.skipTo('23:09');
    window.testHook!.walkTo('alley-hatch');
    window.testHook!.skipTo('23:13');
  });
  await expect.poll(() => tasks(page, 'doyle'), patient).toContain('watch move-along');
  await saveScreenshot(page, testInfo, 'moved-along');
  await expect.poll(() => tasks(page, 'doyle'), patient).toContain('move-along watch');

  await page.evaluate(() => window.testHook!.skipTo('23:40'));
  expect(await tasks(page, 'doyle')).toMatch(/envelope$/);
  expect(errors).toEqual([]);
});
