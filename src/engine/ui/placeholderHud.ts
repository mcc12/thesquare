import { Container, Rectangle, Text, type Application, type TextDropShadow } from 'pixi.js';

import type { InputKindTracker } from '../input/inputKind';
import { uiFont } from './fonts';
import { nextLanguage } from './i18n/languages';
import type { Localizer } from './i18n/localizer';
import { placeholderHudLayout } from './placeholderLayout';

const shadow: Partial<TextDropShadow> = { color: 0x000000, alpha: 0.45, blur: 24, distance: 2, angle: Math.PI / 2 };

/** Smallest tappable size, in CSS pixels (technical spec section 3). */
const minTouchTarget = 44;

/**
 * The starter's title and controls hint, drawn on the canvas until the title screen replaces them (milestone 6).
 * Clicking or tapping the title switches language, the on-screen equivalent of the L key.
 */
export function createPlaceholderHud(app: Application, localizer: Localizer, input: InputKindTracker): Container {
  const hud = new Container({ eventMode: 'passive' });
  const title = new Text({
    style: { fontFamily: uiFont, fontWeight: '700', fill: 0xf7f7ff, wordWrap: true, dropShadow: shadow },
    eventMode: 'static',
    cursor: 'pointer',
  });
  const hint = new Text({
    style: { fontFamily: uiFont, fill: 0xebebff, wordWrap: true, dropShadow: shadow },
    alpha: 0.7,
    // Takes its own taps, so they don't walk the detective to whatever is behind it.
    eventMode: 'static',
  });
  hud.addChild(title, hint);
  app.stage.addChild(hud);

  title.on('pointertap', () => localizer.setLanguage(nextLanguage(localizer.language)));

  const layout = (): void => {
    const { width, height } = app.screen;
    const { margin, titleSize, hintSize } = placeholderHudLayout(width, height);

    title.text = localizer.format('app-title');
    title.style.fontSize = titleSize;
    title.style.letterSpacing = -0.02 * titleSize;
    title.style.wordWrapWidth = width - margin * 2;
    const padX = Math.max(0, (minTouchTarget - title.width) / 2);
    const padY = Math.max(0, (minTouchTarget - title.height) / 2);
    title.hitArea = new Rectangle(-padX, -padY, title.width + padX * 2, title.height + padY * 2);

    hint.text = localizer.format('controls-hint', { input: input.kind });
    hint.style.fontSize = hintSize;
    hint.style.wordWrapWidth = width - margin * 2;
    hint.y = title.height + titleSize * 0.1;

    hud.position.set(margin, margin);
  };

  layout();
  localizer.onChange(layout);
  input.onChange(layout);
  app.renderer.on('resize', layout);

  return hud;
}
