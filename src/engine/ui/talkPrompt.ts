import { Container, type Application } from 'pixi.js';

import { buttonItem, type Item } from './kit/items';
import { safeRect, type Insets } from './kit/layout';
import { fontSize } from './kit/textSize';

const width = 260;

export interface TalkPrompt {
  readonly view: Container;
  /** Offers to talk, or hides the offer when `label` is null. */
  show(label: string | null): void;
}

/** A button at the bottom of the screen for talking to whoever is near. */
export function createTalkPrompt(app: Application, insets: () => Insets, onTap: () => void): TalkPrompt {
  const view = new Container({ label: 'talk-prompt', visible: false });
  app.stage.addChild(view);
  let button: Item | null = null;
  let shown: string | null = null;

  const place = (): void => {
    if (!button) return;
    const area = safeRect(app.screen.width, app.screen.height, insets());
    const across = Math.min(width, area.width);
    const height = button.layout(across);
    view.position.set(area.x + (area.width - across) / 2, area.y + area.height - height);
  };
  app.renderer.on('resize', place);

  return {
    view,
    show(label) {
      view.visible = label !== null;
      const key = label === null ? null : `${fontSize(16)} ${label}`;
      if (label === null || key === shown) return;
      shown = key;
      button?.view.destroy({ children: true });
      button = buttonItem({ label, onTap });
      view.addChild(button.view);
      place();
    },
  };
}
