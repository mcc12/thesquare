import { expect, test } from '@playwright/test';

import { openGame, openTitle, pressButton, saveScreenshot, waitForFrames, watchErrors } from './support';

test('a new detective is named and dressed, and saves carry their name', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openTitle(page);
  await saveScreenshot(page, testInfo, 'title');

  await pressButton(page, 'title-new', isMobile);
  await saveScreenshot(page, testInfo, 'creation');
  await pressButton(page, 'creation-name', isMobile);
  await page.keyboard.type('Siân Rees');
  await waitForFrames(page);
  await saveScreenshot(page, testInfo, 'typing');
  await page.keyboard.press('Enter');
  await pressButton(page, 'pronouns-custom', isMobile);
  await saveScreenshot(page, testInfo, 'custom-pronouns');
  await pressButton(page, 'pronouns-feminine', isMobile);
  await page.keyboard.press('End');
  await waitForFrames(page);
  await pressButton(page, 'hat-next', isMobile);
  await saveScreenshot(page, testInfo, 'dressed');
  await pressButton(page, 'creation-begin', isMobile);
  await saveScreenshot(page, testInfo, 'started');

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'pause-detective', isMobile);
  await saveScreenshot(page, testInfo, 'editing');
  await pressButton(page, 'creation-back', isMobile);
  await pressButton(page, 'Save game', isMobile);
  await pressButton(page, 'Slot 1\nEmpty', isMobile);
  await pressButton(page, 'Back', isMobile);

  await openTitle(page);
  await saveScreenshot(page, testInfo, 'title-continue');
  await pressButton(page, 'title-continue', isMobile);
  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'Load game', isMobile);
  await pressButton(page, 'Slot 1\nSiân Rees · Last Call · loop 1', isMobile);
  expect(errors).toEqual([]);
});

test('starting again over a saved game asks first', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await openGame(page);
  await openTitle(page);
  await pressButton(page, 'title-new', isMobile);
  await pressButton(page, 'Start', isMobile);
  await pressButton(page, 'creation-begin', isMobile);
  expect(errors).toEqual([]);
});
