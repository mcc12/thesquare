import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { placeholderHudLayout } from '../src/engine/ui/placeholderLayout';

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

/** Clicks or taps just inside the title, which sits one margin in from the top-left corner. */
async function pressTitle(page: Page, isMobile: boolean): Promise<void> {
  const { width = 0, height = 0 } = page.viewportSize() ?? {};
  const { margin } = placeholderHudLayout(width, height);
  const position = { x: margin + 12, y: margin + 12 };
  if (isMobile) {
    await page.locator('canvas').tap({ position });
  } else {
    await page.locator('canvas').click({ position });
  }
}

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

test('switches through German and Welsh and remembers the choice', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  const html = page.locator('html');
  const switchLanguage = isMobile ? () => pressTitle(page, true) : () => page.keyboard.press('l');
  await openGame(page);

  await switchLanguage();
  await expect(html).toHaveAttribute('lang', 'de');
  await expect(page.locator('canvas')).toHaveAttribute('aria-label', /Häuserblock/);
  await waitForFrames(page);
  await saveScreenshot(page, testInfo, 'de');

  await switchLanguage();
  await expect(html).toHaveAttribute('lang', 'cy');
  await waitForFrames(page);
  await saveScreenshot(page, testInfo, 'cy');

  await page.reload();
  await expect(html).toHaveAttribute('lang', 'cy');
  await waitForFrames(page);

  await pressTitle(page, isMobile);
  await expect(html).toHaveAttribute('lang', 'en');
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
