import { Container, Text, type Application, type TextDropShadow } from 'pixi.js';

import type { InputKindTracker } from '../input/inputKind';
import { uiFont } from './fonts';
import type { Localizer } from './i18n/localizer';
import { minTouchTarget, type Insets } from './kit/layout';
import { placeholderHudLayout } from './placeholderLayout';

const shadow: Partial<TextDropShadow> = { color: 0x000000, alpha: 0.45, blur: 24, distance: 2, angle: Math.PI / 2 };

/** The starter's title and controls hint, drawn on the canvas until the title screen replaces them (milestone 4). */
export function createPlaceholderHud(
  app: Application,
  localizer: Localizer,
  input: InputKindTracker,
  insets: () => Insets,
): Container {
  const hud = new Container({ eventMode: 'passive' });
  const title = new Text({
    style: { fontFamily: uiFont, fontWeight: '700', fill: 0xf7f7ff, wordWrap: true, dropShadow: shadow },
    // Takes its own taps, so they don't walk the detective to whatever is behind it.
    eventMode: 'static',
  });
  const hint = new Text({
    style: { fontFamily: uiFont, fill: 0xebebff, wordWrap: true, dropShadow: shadow },
    alpha: 0.7,
    eventMode: 'static',
  });
  hud.addChild(title, hint);
  app.stage.addChild(hud);

  const layout = (): void => {
    const { width, height } = app.screen;
    const { margin, titleSize, hintSize } = placeholderHudLayout(width, height);
    const safe = insets();
    // Clear of the corner buttons on the right.
    const textWidth = width - margin * 2 - safe.left - safe.right - minTouchTarget;

    title.text = localizer.format('app-title');
    title.style.fontSize = titleSize;
    title.style.letterSpacing = -0.02 * titleSize;
    title.style.wordWrapWidth = textWidth;

    hint.text = localizer.format('controls-hint', { input: input.kind });
    hint.style.fontSize = hintSize;
    hint.style.wordWrapWidth = textWidth;
    hint.y = title.height + titleSize * 0.1;

    hud.position.set(margin + safe.left, margin + safe.top);
  };

  layout();
  localizer.onChange(layout);
  input.onChange(layout);
  app.renderer.on('resize', layout);

  return hud;
}
