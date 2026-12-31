import { Container, Graphics, Text, type Application } from 'pixi.js';

import { uiFont } from './fonts';
import { fontSize } from './kit/textSize';

export interface Caption {
  /** Identifies the speaker, so their bubble can be reused. */
  readonly key: string;
  readonly text: string;
  /** Screen position of the speaker's head, which the caption sits above. */
  readonly x: number;
  readonly y: number;
}

interface Bubble {
  readonly root: Container;
  readonly back: Graphics;
  readonly label: Text;
  shown: string;
}

const pad = { x: 8, y: 5 };
const margin = 6;

/** Speech captions over people's heads, until there is a dialogue UI (milestone 4). */
export function createCaptions(app: Application): { show(captions: readonly Caption[]): void } {
  const layer = new Container({ eventMode: 'none' });
  app.stage.addChild(layer);
  const bubbles = new Map<string, Bubble>();

  function bubble(key: string): Bubble {
    let found = bubbles.get(key);
    if (!found) {
      const root = new Container();
      const back = new Graphics();
      const label = new Text({ style: { fontFamily: uiFont, fill: 0xf7f7ff, wordWrap: true, align: 'center' } });
      label.anchor.set(0.5, 1);
      label.y = -pad.y;
      root.addChild(back, label);
      layer.addChild(root);
      found = { root, back, label, shown: '' };
      bubbles.set(key, found);
    }
    return found;
  }

  return {
    show(captions) {
      for (const { root } of bubbles.values()) root.visible = false;
      const { width } = app.screen;
      const wrap = Math.min(260, width - (margin + pad.x) * 2);
      for (const { key, text, x, y } of captions) {
        const { root, back, label } = bubble(key);
        const found = bubbles.get(key)!;
        const layout = `${wrap}:${fontSize(15)}:${text}`;
        if (found.shown !== layout) {
          found.shown = layout;
          label.style.fontSize = fontSize(15);
          label.style.wordWrapWidth = wrap;
          label.text = text;
          const boxWidth = label.width + pad.x * 2;
          const boxHeight = label.height + pad.y * 2;
          back.clear().roundRect(-boxWidth / 2, -boxHeight, boxWidth, boxHeight, 8).fill({ color: 0x11131f, alpha: 0.85 });
        }
        // Kept on screen sideways, even when the speaker is near the edge.
        const half = label.width / 2 + pad.x + margin;
        root.position.set(Math.round(Math.min(width - half, Math.max(half, x))), Math.round(y));
        root.visible = true;
      }
    },
  };
}
