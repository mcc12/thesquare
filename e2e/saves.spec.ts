import { expect, test } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, watchErrors } from './support';

test('a reset saves automatically, and reloading carries on with the notebook', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  const state = () => page.evaluate(() => ({ loop: window.testHook!.loopNumber(), notes: window.testHook!.notes() }));

  await page.evaluate(() => {
    window.testHook!.walkTo('phone');
    window.testHook!.finishLoop();
  });
  const saved = await state();
  expect(saved.loop).toBe(2);
  expect(saved.notes).toBeGreaterThan(0);

  await page.reload();
  await openGame(page);
  expect((await state()).loop).toBe(2);
  expect((await state()).notes).toBeGreaterThanOrEqual(saved.notes);
  expect(errors).toEqual([]);
});
