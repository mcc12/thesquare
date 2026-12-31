import { expect, type Page, type TestInfo } from '@playwright/test';

import type {} from '../src/testHook';

/** Collects console errors and uncaught exceptions from the page. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Opens the title screen, waiting until the canvas is labelled, which happens after the first scene is built. */
export async function openTitle(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /.+/);
  await waitForFrames(page);
}

/** Opens the game and gets past the title screen, carrying on a saved game or else starting a new one. */
export async function openGame(page: Page): Promise<void> {
  await openTitle(page);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (await page.evaluate(() => window.testHook!.buttonCentre('title-continue') !== null)) {
    await pressButton(page, 'title-continue', touch);
  } else {
    await pressButton(page, 'title-new', touch);
    await pressButton(page, 'creation-begin', touch);
  }
}

/** Clicks or taps a button drawn on the canvas, found by its label. */
export async function pressButton(page: Page, label: string, isMobile: boolean): Promise<void> {
  await expect.poll(() => page.evaluate((name) => window.testHook!.buttonCentre(name), label)).not.toBeNull();
  const position = (await page.evaluate((name) => window.testHook!.buttonCentre(name), label))!;
  const canvas = page.locator('canvas');
  await (isMobile ? canvas.tap({ position }) : canvas.click({ position }));
  await waitForFrames(page);
}

export async function waitForFrames(page: Page): Promise<void> {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** Saves a screenshot to the test's output folder and attaches it to the report. */
export async function saveScreenshot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}
