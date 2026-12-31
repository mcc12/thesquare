import { Container, Text, type Application, type TextDropShadow } from 'pixi.js';

import type { InputKindTracker } from '../input/inputKind';
import { uiFont } from './fonts';
import type { Localizer } from './i18n/localizer';
import { minTouchTarget, type Insets } from './kit/layout';
import { fontSize, onTextScale } from './kit/textSize';
import { placeholderHudLayout } from './placeholderLayout';

const shadow: Partial<TextDropShadow> = { color: 0x000000, alpha: 0.45, blur: 24, distance: 2, angle: Math.PI / 2 };

/** The controls hint, drawn on the canvas in the top-left corner. */
export function createPlaceholderHud(
  app: Application,
  localizer: Localizer,
  input: InputKindTracker,
  insets: () => Insets,
): Container {
  const hud = new Container({ eventMode: 'passive' });
  const hint = new Text({
    style: { fontFamily: uiFont, fill: 0xebebff, wordWrap: true, dropShadow: shadow },
    alpha: 0.7,
    // Takes its own taps, so they don't walk the detective to whatever is behind it.
    eventMode: 'static',
  });
  hud.addChild(hint);
  app.stage.addChild(hud);

  const layout = (): void => {
    const { width, height } = app.screen;
    const { margin, hintSize } = placeholderHudLayout(width, height);
    const safe = insets();

    hint.text = localizer.format('controls-hint', { input: input.kind });
    hint.style.fontSize = fontSize(hintSize);
    // Clear of the corner buttons on the right.
    hint.style.wordWrapWidth = width - margin * 2 - safe.left - safe.right - minTouchTarget;

    hud.position.set(margin + safe.left, margin + safe.top);
  };

  layout();
  localizer.onChange(layout);
  input.onChange(layout);
  onTextScale(layout);
  app.renderer.on('resize', layout);

  return hud;
}
