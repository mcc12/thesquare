import { Container, Graphics, Text, type Application } from 'pixi.js';

import { uiFont } from './fonts';
import { minTouchTarget, safeRect, type Insets } from './kit/layout';
import { fontSize } from './kit/textSize';
import { theme } from './kit/theme';

const maxWidth = 440;
const pad = { x: 14, y: 10 };

export interface Notices {
  readonly view: Container;
  /** Queues a notice. It is asked for its text when shown, so it follows the language. */
  push(text: () => string): void;
  /** Runs the notices on by `elapsedMs`, unless `paused`, when they also hide. */
  update(elapsedMs: number, paused: boolean): void;
  clear(): void;
}

/** How long a notice stays up: longer for more to read. */
export const noticeMs = (text: string): number => 2500 + text.length * 40;

/**
 * Short notes at the bottom of the screen, above where the talk prompt goes, for things worth
 * knowing: a clue noted, something picked up, a loud noise. One at a time, and taps go through
 * them to the scene.
 */
export function createNotices(app: Application, insets: () => Insets): Notices {
  const view = new Container({ label: 'notices', visible: false, eventMode: 'none' });
  const back = new Graphics();
  const label = new Text({ text: '', style: { fontFamily: uiFont, fill: theme.ink, wordWrap: true, align: 'center' } });
  label.anchor.set(0.5, 0);
  view.addChild(back, label);
  app.stage.addChild(view);
  const queue: (() => string)[] = [];
  let remaining = 0;
  let drawn = '';

  const next = (): void => {
    queue.shift();
    remaining = 0;
    view.visible = false;
  };

  const draw = (text: string): void => {
    const area = safeRect(app.screen.width, app.screen.height, insets());
    const across = Math.min(maxWidth, area.width - 16);
    const key = `${across} ${area.x} ${area.y + area.height} ${fontSize(15)} ${text}`;
    if (key === drawn) return;
    drawn = key;
    label.style.fontSize = fontSize(15);
    label.style.wordWrapWidth = across - pad.x * 2;
    label.text = text;
    const width = label.width + pad.x * 2;
    const height = label.height + pad.y * 2;
    back.clear().roundRect(-width / 2, 0, width, height, theme.radius).fill({ color: theme.panel, alpha: 0.94 });
    back.stroke({ color: theme.accent, width: 1 });
    label.position.set(0, pad.y);
    view.position.set(Math.round(area.x + area.width / 2), Math.round(area.y + area.height - minTouchTarget - 12 - height));
  };

  return {
    view,
    push(text) {
      queue.push(text);
    },
    update(elapsedMs, paused) {
      const [first] = queue;
      view.visible = !paused && first !== undefined;
      if (!view.visible) return;
      const text = first();
      draw(text);
      if (remaining <= 0) remaining = noticeMs(text);
      remaining -= elapsedMs;
      if (remaining <= 0) next();
    },
    clear() {
      queue.length = 0;
      remaining = 0;
      view.visible = false;
    },
  };
}
