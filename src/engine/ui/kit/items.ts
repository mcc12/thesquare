import { CanvasTextMetrics, Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';

import { TapTracker } from '../../input/gestures';
import { uiFont } from '../fonts';
import { columns, minTouchTarget, stack } from './layout';
import { fontSize } from './textSize';
import { theme } from './theme';

/** Something that can be reached and pressed with the keyboard. */
export interface Focusable {
  readonly view: Container;
  focus(focused: boolean): void;
  activate(): void;
}

/** A piece of a screen: it lays itself out to a width and reports how tall it is. */
export interface Item {
  readonly view: Container;
  /** Returns the height used, which is at least `minHeight` for things that can stretch. */
  layout(width: number, minHeight?: number): number;
  focusables?(): readonly Focusable[];
}

export interface TextOptions {
  readonly size?: number;
  readonly color?: number;
  readonly bold?: boolean;
  readonly align?: 'left' | 'center';
  /** Crossed through, for left-aligned text. */
  readonly struck?: boolean;
}

/** Wrapped text, so longer languages just take more lines. */
export function textItem(
  content: string,
  { size = 16, color = theme.ink, bold = false, align = 'left', struck = false }: TextOptions = {},
): Item {
  const view = new Container();
  const text = new Text({
    text: content,
    style: { fontFamily: uiFont, fontSize: fontSize(size), fill: color, fontWeight: bold ? '700' : '400', wordWrap: true, breakWords: true, align },
  });
  view.addChild(text);
  const strikes = struck ? view.addChild(new Graphics()) : null;
  return {
    view,
    layout(width) {
      text.style.wordWrapWidth = width;
      text.x = align === 'center' ? Math.round((width - text.width) / 2) : 0;
      if (strikes) {
        const { lineWidths, lineHeight } = CanvasTextMetrics.measureText(content, text.style);
        strikes.clear();
        lineWidths.forEach((line, index) => strikes.rect(0, Math.round((index + 0.5) * lineHeight), line, 1.5).fill(color));
      }
      return Math.ceil(text.height);
    },
  };
}

export interface NoteOptions {
  readonly id: number;
  /** A small muted line, such as a time, above the text. */
  readonly meta: string;
  readonly text: string;
  readonly pinned: boolean;
  readonly struck: boolean;
  readonly onPin: () => void;
  readonly onStrike: () => void;
}

/** A note with buttons beside it to pin it or cross it off. */
export function noteItem({ id, meta, text, pinned, struck, onPin, onStrike }: NoteOptions): Item {
  const view = new Container();
  const parts = [textItem(meta, { size: 13, color: theme.muted }), textItem(text, { struck, color: struck ? theme.muted : theme.ink })];
  const pin = buttonItem({ label: pinned ? '★' : '☆', name: `pin-${id}`, selected: pinned, onTap: onPin });
  const strike = buttonItem({ label: '✕', name: `strike-${id}`, selected: struck, onTap: onStrike });
  view.addChild(...parts.map((part) => part.view), pin.view, strike.view);
  return {
    view,
    layout(width) {
      const side = minTouchTarget + theme.gap;
      const [head, body] = parts.map((part) => part.layout(width - side * 2));
      parts[1].view.y = head + 2;
      pin.layout(minTouchTarget);
      strike.layout(minTouchTarget);
      pin.view.x = width - side - minTouchTarget;
      strike.view.x = width - minTouchTarget;
      return Math.max(minTouchTarget, head + 2 + body);
    },
    focusables: () => [pin, strike],
  };
}

export interface ButtonOptions {
  readonly label: string;
  readonly onTap: () => void;
  /** Drawn highlighted, such as the chosen language. */
  readonly selected?: boolean;
  readonly disabled?: boolean;
  /** What tests find it by, if not its label. */
  readonly name?: string;
}

/** A button at least a fingertip tall, which only fires for a tap, not for the start of a scroll. */
export function buttonItem({ label, onTap, selected = false, disabled = false, name = label }: ButtonOptions): Item & Focusable {
  const view = new Container({ eventMode: 'static', cursor: disabled ? 'default' : 'pointer', label: name });
  const back = new Graphics();
  const text = new Text({
    text: label,
    style: { fontFamily: uiFont, fontSize: fontSize(16), fill: disabled ? theme.muted : theme.ink, wordWrap: true, breakWords: true, align: 'center' },
  });
  text.anchor.set(0.5);
  view.addChild(back, text);
  const taps = new TapTracker();
  let hovered = false;
  let focused = false;
  let size = { width: 0, height: 0 };

  const paint = (): void => {
    const fill = selected ? theme.buttonSelected : hovered && !disabled ? theme.buttonHover : theme.button;
    back
      .clear()
      .roundRect(0, 0, size.width, size.height, theme.radius)
      .fill({ color: fill, alpha: disabled ? 0.5 : 1 })
      .stroke({ color: focused ? theme.accent : theme.edge, width: focused ? 2 : 1 });
  };
  const activate = (): void => {
    if (!disabled) onTap();
  };

  view.on('pointerover', () => {
    hovered = true;
    paint();
  });
  view.on('pointerout', () => {
    hovered = false;
    paint();
  });
  view.on('pointerdown', (event: FederatedPointerEvent) => {
    if (event.button === 0) taps.down(event.pointerId, event.global.x, event.global.y, event.pointerType);
  });
  view.on('globalpointermove', (event: FederatedPointerEvent) => taps.move(event.pointerId, event.global.x, event.global.y));
  view.on('pointerupoutside', (event: FederatedPointerEvent) => taps.cancel(event.pointerId));
  view.on('pointertap', (event: FederatedPointerEvent) => {
    if (taps.up(event.pointerId, event.global.x, event.global.y)) activate();
  });

  const item: Item & Focusable = {
    view,
    layout(width, minHeight = minTouchTarget) {
      text.style.wordWrapWidth = width - 24;
      const height = Math.max(minTouchTarget, minHeight, Math.ceil(text.height) + 16);
      size = { width, height };
      text.position.set(width / 2, height / 2);
      view.hitArea = new Rectangle(0, 0, width, height);
      paint();
      return height;
    },
    focus(value) {
      focused = value;
      paint();
    },
    activate,
    focusables: () => (disabled ? [] : [item]),
  };
  return item;
}

/** A box of typed text. `show` repaints it as the player types, without rebuilding the screen. */
export function textFieldItem({
  name,
  value,
  placeholder,
  onTap,
}: {
  readonly name: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onTap: () => void;
}): Item & Focusable & { show(value: string, editing: boolean): void } {
  const button = buttonItem({ label: '', name, onTap });
  const view = button.view;
  const text = new Text({ style: { fontFamily: uiFont, fontSize: fontSize(16), fill: theme.ink } });
  const caret = new Graphics();
  view.addChild(text, caret);
  let current = value;
  let editing = false;
  let width = 0;

  const paint = (): void => {
    const empty = current === '';
    text.text = empty && !editing ? placeholder : current;
    text.style.fill = empty && !editing ? theme.muted : theme.ink;
    // Long values show their end, where the typing is.
    text.scale.set(Math.min(1, (width - 28) / Math.max(1, text.width / text.scale.x)));
    text.position.set(12, (minTouchTarget - text.height) / 2);
    caret.clear();
    if (editing) caret.rect(text.x + (empty ? 0 : text.width) + 1, 12, 2, minTouchTarget - 24).fill(theme.accent);
  };

  return {
    view,
    layout(next) {
      width = next;
      const height = button.layout(next);
      paint();
      return height;
    },
    focus: (focused) => button.focus(focused),
    activate: button.activate,
    focusables() {
      return [this];
    },
    show(next, typing) {
      current = next;
      editing = typing;
      paint();
    },
  };
}

/** A choice stepped through with arrows either side, such as "Hat: Fedora". */
export function stepperItem({
  name,
  label,
  onStep,
}: {
  readonly name: string;
  readonly label: string;
  readonly onStep: (step: number) => void;
}): Item {
  const view = new Container();
  const previous = buttonItem({ label: '‹', name: `${name}-prev`, onTap: () => onStep(-1) });
  const next = buttonItem({ label: '›', name: `${name}-next`, onTap: () => onStep(1) });
  const value = textItem(label, { align: 'center' });
  view.addChild(previous.view, value.view, next.view);
  return {
    view,
    layout(width) {
      const side = minTouchTarget + theme.gap;
      const textHeight = value.layout(width - side * 2);
      const height = Math.max(minTouchTarget, textHeight);
      previous.layout(minTouchTarget, height);
      next.layout(minTouchTarget, height);
      value.view.position.set(side, Math.round((height - textHeight) / 2));
      next.view.x = width - minTouchTarget;
      return height;
    },
    focusables: () => [previous, next],
  };
}

/** Items side by side in equal columns, wrapping onto more rows when the screen is narrow. */
export function rowItem(items: readonly Item[], minColumn = 130): Item {
  const view = new Container();
  for (const item of items) view.addChild(item.view);
  return {
    view,
    layout(width) {
      const count = columns(width, items.length, minColumn, theme.gap);
      const column = (width - theme.gap * (count - 1)) / count;
      const rows: Item[][] = [];
      for (let index = 0; index < items.length; index += count) rows.push(items.slice(index, index + count));
      const heights = rows.map((row) => {
        const height = Math.max(...row.map((item) => item.layout(column)));
        // Lay out again so every button in the row is as tall as the tallest.
        for (const item of row) item.layout(column, height);
        return height;
      });
      const placed = stack(heights, theme.gap);
      rows.forEach((row, r) => row.forEach((item, c) => item.view.position.set(c * (column + theme.gap), placed.tops[r])));
      return placed.height;
    },
    focusables: () => items.flatMap((item) => item.focusables?.() ?? []),
  };
}

/** Items one under another; returns the total height. */
export function layoutStack(items: readonly Item[], width: number): number {
  const placed = stack(
    items.map((item) => item.layout(width)),
    theme.gap,
  );
  items.forEach((item, index) => (item.view.y = placed.tops[index]));
  return placed.height;
}
