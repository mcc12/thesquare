import { Container, Graphics, Rectangle, type FederatedPointerEvent, type FederatedWheelEvent } from 'pixi.js';

import { slopFor } from '../../input/gestures';
import { clampScroll } from './layout';
import { theme } from './theme';

const lineHeight = 16;

export interface ScrollView {
  readonly view: Container;
  readonly content: Container;
  /** Shows `contentHeight` of content in a window `width` wide, with the scroll bar just outside it. */
  layout(width: number, height: number, contentHeight: number): void;
  /** Scrolls just far enough to show the band from `top` to `top + height`. */
  reveal(top: number, height: number): void;
  readonly offset: number;
  /** The height of the window. */
  readonly height: number;
  scrollTo(offset: number): void;
}

/** A window onto taller content, scrolled by dragging, the wheel or the keyboard. */
export function createScrollView(): ScrollView {
  const view = new Container({ eventMode: 'static' });
  const content = new Container();
  const mask = new Graphics();
  const bar = new Graphics();
  view.addChild(content, mask, bar);
  content.mask = mask;

  let offset = 0;
  let size = { width: 0, height: 0 };
  let contentHeight = 0;
  let drag: { id: number; y: number; slop: number; offset: number; active: boolean } | null = null;

  const scrollTo = (value: number): void => {
    offset = clampScroll(value, contentHeight, size.height);
    content.y = -offset;
    bar.clear();
    if (contentHeight > size.height) {
      const length = Math.max(24, (size.height * size.height) / contentHeight);
      const top = (offset / (contentHeight - size.height)) * (size.height - length);
      bar.roundRect(size.width + 4, top, 4, length, 2).fill({ color: theme.muted, alpha: 0.6 });
    }
  };

  view.on('pointerdown', (event: FederatedPointerEvent) => {
    drag = { id: event.pointerId, y: event.global.y, slop: slopFor(event.pointerType), offset, active: false };
  });
  view.on('globalpointermove', (event: FederatedPointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    const moved = event.global.y - drag.y;
    drag.active ||= Math.abs(moved) > drag.slop;
    if (drag.active) scrollTo(drag.offset - moved);
  });
  const release = (event: FederatedPointerEvent): void => {
    if (drag?.id === event.pointerId) drag = null;
  };
  view.on('pointerup', release);
  view.on('pointerupoutside', release);
  view.on('pointercancel', release);
  view.on('wheel', (event: FederatedWheelEvent) => scrollTo(offset + event.deltaY * (event.deltaMode === 1 ? lineHeight : 1)));

  return {
    view,
    content,
    layout(width, height, total) {
      size = { width, height };
      contentHeight = total;
      mask.clear().rect(0, 0, width, height).fill(0xffffff);
      view.hitArea = new Rectangle(0, 0, width, height);
      scrollTo(offset);
    },
    reveal(top, height) {
      if (top < offset) scrollTo(top);
      else if (top + height > offset + size.height) scrollTo(top + height - size.height);
    },
    get offset() {
      return offset;
    },
    get height() {
      return size.height;
    },
    scrollTo,
  };
}
