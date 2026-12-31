import { expect, test } from '@playwright/test';

import { openGame, pressButton, saveScreenshot, waitForFrames, watchErrors } from './support';

test('draws everything on the canvas with no console errors', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);

  await openGame(page);

  await expect(page).toHaveTitle('The Square');
  await expect(page.locator('#app > *')).toHaveCount(1);
  await expect(page.locator('#app > canvas')).toBeVisible();
  expect((await page.locator('body').innerText()).trim()).toBe('');
  await expect(page.locator('canvas')).toHaveAttribute(
    'aria-label',
    isMobile ? /pinch to zoom/ : /scroll to zoom/,
  );
  await saveScreenshot(page, testInfo, 'en');
  expect(errors).toEqual([]);
});

test('switches through German and Welsh from the pause menu and remembers the choice', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  const html = page.locator('html');
  await openGame(page);

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'Deutsch', isMobile);
  await expect(html).toHaveAttribute('lang', 'de');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /Häuserblock/);
  await saveScreenshot(page, testInfo, 'de-pause');

  await pressButton(page, 'Cymraeg', isMobile);
  await expect(html).toHaveAttribute('lang', 'cy');
  await saveScreenshot(page, testInfo, 'cy-pause');
  await pressButton(page, 'Parhau', isMobile);
  await saveScreenshot(page, testInfo, 'cy');

  await openGame(page);
  await expect(html).toHaveAttribute('lang', 'cy');

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'English', isMobile);
  await expect(html).toHaveAttribute('lang', 'en');

  // The menu works from the keyboard too: Tab to the second language and press it.
  if (!isMobile) {
    for (const key of ['Tab', 'Tab', 'Enter']) await page.keyboard.press(key);
    await expect(html).toHaveAttribute('lang', 'de');
  }
  expect(errors).toEqual([]);
});

test('time stands still and the detective stays put behind the pause menu', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await openGame(page);
  const clock = () => page.evaluate(() => window.testHook!.clock());
  const detective = () => page.evaluate(() => window.testHook!.detective()!);

  await pressButton(page, 'pause', isMobile);
  const paused = { clock: await clock(), detective: await detective() };
  // Beside the panel, where the scene would take a tap if the menu weren't open.
  const { height = 0 } = page.viewportSize() ?? {};
  await (isMobile ? page.locator('canvas').tap({ position: { x: 4, y: height - 4 } }) : page.locator('canvas').click({ position: { x: 4, y: height - 4 } }));
  if (!isMobile) await page.keyboard.down('w');
  // Longer than a game minute, which is ten seconds of real time.
  await page.waitForTimeout(11_000);
  if (!isMobile) await page.keyboard.up('w');

  expect(await clock()).toBe(paused.clock);
  expect(await detective()).toEqual(paused.detective);

  await (isMobile ? pressButton(page, 'Resume', true) : page.keyboard.press('Escape'));
  await expect.poll(clock, { timeout: 30_000 }).not.toBe(paused.clock);
  expect(errors).toEqual([]);
});

test('settings change the text size and sound, and are remembered', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);

  await pressButton(page, 'pause', isMobile);
  await pressButton(page, 'pause-settings', isMobile);
  await pressButton(page, 'volume-prev', isMobile);
  await pressButton(page, 'sound-captions', isMobile);
  await pressButton(page, 'text-size-next', isMobile);
  await pressButton(page, 'text-size-next', isMobile);
  await saveScreenshot(page, testInfo, 'settings-larger');
  await pressButton(page, 'settings-close', isMobile);

  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-square.settings') ?? '{}'));
  expect(await saved()).toMatchObject({ textSize: 'larger', volume: 50, soundCaptions: false });
  expect(errors).toEqual([]);
});

test('clicking or tapping the scene leaves the language alone', async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await openGame(page);

  const canvas = page.locator('canvas');
  const { width = 0, height = 0 } = page.viewportSize() ?? {};
  const position = { x: width / 2, y: height * 0.6 };
  await (isMobile ? canvas.tap({ position }) : canvas.click({ position }));
  await waitForFrames(page);

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(errors).toEqual([]);
});

test.describe('with the browser set to German', () => {
  test.use({ locale: 'de-AT' });

  test('starts in German and wraps the text to fit', async ({ page }, testInfo) => {
    const errors = watchErrors(page);

    await openGame(page);

    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await saveScreenshot(page, testInfo, 'de-browser');
    expect(errors).toEqual([]);
  });
});
