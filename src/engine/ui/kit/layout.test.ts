import { describe, expect, it } from 'vitest';

import { clampScroll, columns, panelRect, safeRect, sideRects, stack } from './layout';

describe('safeRect', () => {
  it('keeps clear of the notch and home bar', () => {
    const rect = safeRect(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    expect(rect.y).toBeGreaterThanOrEqual(47);
    expect(rect.y + rect.height).toBeLessThanOrEqual(844 - 34);
    expect(rect.x).toBeGreaterThan(0);
  });
});

describe('panelRect', () => {
  const area = { x: 10, y: 20, width: 800, height: 600 };

  it('centres a short panel and caps its width', () => {
    expect(panelRect(area, 200, 500)).toEqual({ x: 160, y: 220, width: 500, height: 200 });
  });

  it('sits along the bottom when asked, and never overflows', () => {
    expect(panelRect(area, 200, 900, 'bottom')).toEqual({ x: 10, y: 420, width: 800, height: 200 });
    expect(panelRect(area, 2000, 900).height).toBe(600);
  });
});

describe('sideRects', () => {
  const area = { x: 10, y: 10, width: 900, height: 400 };

  it('puts the panel on the right of a wide screen, the picture to its left', () => {
    const { panel, picture } = sideRects(area, 1000, 480, 10);

    expect(panel).toEqual({ x: 430, y: 10, width: 480, height: 400 });
    expect(picture).toEqual({ x: 10, y: 10, width: 410, height: 400 });
  });

  it('puts the panel along the bottom of an upright screen, leaving the picture room above', () => {
    const { panel, picture } = sideRects({ x: 0, y: 0, width: 400, height: 1000 }, 2000, 480, 10);

    expect(panel).toEqual({ x: 0, y: 380, width: 400, height: 620 });
    expect(picture).toEqual({ x: 0, y: 0, width: 400, height: 370 });
  });
});

describe('scrolling', () => {
  it('stops at the top and the end of the content', () => {
    expect(clampScroll(-40, 500, 200)).toBe(0);
    expect(clampScroll(400, 500, 200)).toBe(300);
    expect(clampScroll(50, 100, 200)).toBe(0);
  });
});

describe('columns', () => {
  it('drops to fewer columns on narrow screens, always at least one', () => {
    expect(columns(600, 3, 130, 10)).toBe(3);
    expect(columns(300, 3, 130, 10)).toBe(2);
    expect(columns(100, 3, 130, 10)).toBe(1);
  });
});

describe('stack', () => {
  it('puts gaps between boxes but not after the last', () => {
    expect(stack([10, 20, 30], 5)).toEqual({ tops: [0, 15, 40], height: 70 });
    expect(stack([], 5)).toEqual({ tops: [], height: 0 });
  });
});
