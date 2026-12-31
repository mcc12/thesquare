/** Smallest tappable size, in CSS pixels (technical spec section 3). */
export const minTouchTarget = 44;

/** Screen edges covered by a notch, rounded corner or home bar, in CSS pixels. */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const clamp = (min: number, value: number, max: number): number => Math.min(max, Math.max(min, value));

/** The part of the screen that's safe to draw UI in, with a margin that grows with the screen. */
export function safeRect(width: number, height: number, insets: Insets): Rect {
  const margin = Math.round(clamp(8, Math.min(width, height) * 0.03, 32));
  return {
    x: insets.left + margin,
    y: insets.top + margin,
    width: Math.max(0, width - insets.left - insets.right - margin * 2),
    height: Math.max(0, height - insets.top - insets.bottom - margin * 2),
  };
}

/** A panel in `area`, no wider than reads comfortably and as tall as its content, centred or along the bottom. */
export function panelRect(area: Rect, contentHeight: number, maxWidth: number, placement: 'center' | 'bottom' = 'center'): Rect {
  const width = Math.min(area.width, maxWidth);
  const height = Math.min(area.height, contentHeight);
  const spare = area.height - height;
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (placement === 'bottom' ? spare : spare / 2)),
    width,
    height,
  };
}

/** Where to put a panel and the picture it shares the screen with. */
export interface SideLayout {
  readonly panel: Rect;
  readonly picture: Rect;
}

/** The panel on the right, or along the bottom when the screen is upright, with the picture beside it. */
export function sideRects(area: Rect, contentHeight: number, maxWidth: number, gap: number): SideLayout {
  if (area.width > area.height) {
    const width = Math.min(maxWidth, Math.round(area.width * 0.55));
    const height = Math.min(area.height, contentHeight);
    return {
      panel: { x: area.x + area.width - width, y: Math.round(area.y + (area.height - height) / 2), width, height },
      picture: { x: area.x, y: area.y, width: Math.max(0, area.width - width - gap), height: area.height },
    };
  }
  const width = Math.min(area.width, maxWidth);
  const height = Math.min(contentHeight, Math.round(area.height * 0.62));
  const y = area.y + area.height - height;
  return {
    panel: { x: Math.round(area.x + (area.width - width) / 2), y, width, height },
    picture: { x: area.x, y: area.y, width: area.width, height: Math.max(0, y - area.y - gap) },
  };
}

/** How far down a scrolled view may sit: never past the last of its content. */
export function clampScroll(offset: number, contentHeight: number, viewHeight: number): number {
  return clamp(0, offset, Math.max(0, contentHeight - viewHeight));
}

/** How many equal columns `count` boxes fit in, each at least `minWidth` wide. */
export function columns(width: number, count: number, minWidth: number, gap: number): number {
  return clamp(1, Math.floor((width + gap) / (minWidth + gap)), Math.max(1, count));
}

/** Places boxes one under another. Returns each top edge and the total height. */
export function stack(heights: readonly number[], gap: number): { tops: number[]; height: number } {
  let y = 0;
  const tops = heights.map((height) => {
    const top = y;
    y += height + gap;
    return top;
  });
  return { tops, height: Math.max(0, y - gap) };
}
