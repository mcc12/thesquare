import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Collects console errors and uncaught exceptions from the page. */
function watchErrors(page: Page): string[] {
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
async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /.+/);
  await waitForFrames(page);
}

async function waitForFrames(page: Page): Promise<void> {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** Saves a screenshot to the test's output folder and attaches it to the report. */
async function saveScreenshot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

test('draws everything on the canvas with no console errors', async ({ page }, testInfo) => {
  const errors = watchErrors(page);

  await openGame(page);

  await expect(page).toHaveTitle('The Square');
  await expect(page.locator('#app > *')).toHaveCount(1);
  await expect(page.locator('#app > canvas')).toBeVisible();
  expect((await page.locator('body').innerText()).trim()).toBe('');
  await saveScreenshot(page, testInfo, 'en');
  expect(errors).toEqual([]);
});

test('L cycles through German and Welsh and the choice is remembered', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  const html = page.locator('html');
  await openGame(page);

  await page.keyboard.press('l');
  await expect(html).toHaveAttribute('lang', 'de');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /Würfel/);
  await waitForFrames(page);
  await saveScreenshot(page, testInfo, 'de');

  await page.keyboard.press('l');
  await expect(html).toHaveAttribute('lang', 'cy');
  await waitForFrames(page);
  await saveScreenshot(page, testInfo, 'cy');

  await page.reload();
  await expect(html).toHaveAttribute('lang', 'cy');

  await page.keyboard.press('l');
  await expect(html).toHaveAttribute('lang', 'en');
  expect(errors).toEqual([]);
});

test.describe('on a narrow high-DPI screen set to German', () => {
  test.use({ locale: 'de-AT', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

  test('starts in the browser language and wraps the text', async ({ page }, testInfo) => {
    const errors = watchErrors(page);

    await openGame(page);

    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await saveScreenshot(page, testInfo, 'de-narrow-hidpi');
    expect(errors).toEqual([]);
  });
});
