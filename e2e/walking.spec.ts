import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/testHook';
import { openGame, saveScreenshot, waitForFrames, watchErrors } from './support';

// Without a GPU the game runs at a few frames a second, so allow it time to get there.
const patient = { timeout: 30_000 };

interface Point {
  x: number;
  y: number;
}

async function detective(page: Page): Promise<{ x: number; z: number; moving: boolean }> {
  return page.evaluate(() => window.testHook!.detective()!);
}

/** Which way the camera looks, in radians, and how far off it is across the ground. */
async function camera(page: Page): Promise<{ yaw: number; distance: number }> {
  const { x, z } = await page.evaluate(() => window.testHook!.heading());
  return { yaw: Math.atan2(x, z), distance: Math.hypot(x, z) };
}

async function stopped(page: Page): Promise<void> {
  await expect.poll(async () => (await detective(page)).moving, patient).toBe(false);
}

function viewport(page: Page): { width: number; height: number } {
  return page.viewportSize() ?? { width: 0, height: 0 };
}

/** Plays out touches frame by frame: each frame gives where every finger is. */
async function touch(page: Page, frames: Point[][]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const points = (frame: Point[]) => frame.map((point, id) => ({ ...point, id }));
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(frames[0]) });
  for (const frame of frames.slice(1)) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(frame) });
    await waitForFrames(page);
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
}

/** Positions along the way from one point to another. */
function path(from: Point, to: Point, steps = 8): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  }));
}

test('clicking or tapping the floor walks there', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const before = await detective(page);
  const { width, height } = viewport(page);
  // Down and to the left of the detective, who starts in the middle of the screen. Rosie stands
  // up and to the left.
  const position = { x: width / 2 - height * 0.1, y: height / 2 + height * 0.08 };

  const canvas = page.locator('canvas');
  await (isMobile ? canvas.tap({ position }) : canvas.click({ position }));

  await expect.poll(async () => (await detective(page)).x, patient).toBeLessThan(before.x - 0.5);
  await stopped(page);
  await saveScreenshot(page, testInfo, 'walked');
  expect(errors).toEqual([]);
});

test('the walking keys move the detective while held', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no keyboard');
  const errors = watchErrors(page);
  await openGame(page);
  const before = await detective(page);

  await page.keyboard.down('d');
  await expect.poll(async () => (await detective(page)).x, patient).toBeGreaterThan(before.x + 0.5);
  await page.keyboard.up('d');

  await stopped(page);
  expect(errors).toEqual([]);
});

test('dragging turns the camera without moving the detective', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const before = await detective(page);
  const view = await camera(page);
  const { width, height } = viewport(page);
  const from = { x: width * 0.4, y: height * 0.6 };
  const to = { x: width * 0.7, y: height * 0.6 };

  if (isMobile) {
    await touch(page, path(from, to).map((point) => [point]));
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  }

  await expect.poll(async () => Math.abs((await camera(page)).yaw - view.yaw), patient).toBeGreaterThan(0.3);
  expect(await detective(page)).toEqual(before);
  await saveScreenshot(page, testInfo, 'turned');
  expect(errors).toEqual([]);
});

test('scrolling or pinching zooms without moving the detective', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await openGame(page);
  const before = await detective(page);
  const view = await camera(page);
  const { width, height } = viewport(page);
  const centre = { x: width / 2, y: height * 0.6 };

  if (isMobile) {
    const spread = width * 0.3;
    const left = path({ x: centre.x - 30, y: centre.y }, { x: centre.x - spread, y: centre.y });
    const right = path({ x: centre.x + 30, y: centre.y }, { x: centre.x + spread, y: centre.y });
    await touch(page, left.map((point, i) => [point, right[i]]));
  } else {
    await page.mouse.move(centre.x, centre.y);
    await page.mouse.wheel(0, -600);
  }

  await expect.poll(async () => (await camera(page)).distance, patient).toBeLessThan(view.distance * 0.8);
  expect(await detective(page)).toEqual(before);
  await saveScreenshot(page, testInfo, 'zoomed');
  expect(errors).toEqual([]);
});
