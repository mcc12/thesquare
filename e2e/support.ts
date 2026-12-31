import { expect, type Page, type TestInfo } from '@playwright/test';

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

/** Opens the game and waits until the canvas is labelled, which happens after the first scene is built. */
export async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /.+/);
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
