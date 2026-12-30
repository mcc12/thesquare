import { Container, Text, type Application, type TextDropShadow } from 'pixi.js';

import { uiFont } from './fonts';
import type { Localizer } from './i18n/localizer';

const clamp = (min: number, value: number, max: number): number => Math.min(max, Math.max(min, value));

const shadow: Partial<TextDropShadow> = { color: 0x000000, alpha: 0.45, blur: 24, distance: 2, angle: Math.PI / 2 };

/** The starter's title and controls hint, drawn on the canvas until the title screen replaces them (milestone 6). */
export function createPlaceholderHud(app: Application, localizer: Localizer): Container {
  const hud = new Container({ eventMode: 'none' });
  const title = new Text({
    style: { fontFamily: uiFont, fontWeight: '700', fill: 0xf7f7ff, wordWrap: true, dropShadow: shadow },
  });
  const hint = new Text({
    style: { fontFamily: uiFont, fill: 0xebebff, wordWrap: true, dropShadow: shadow },
    alpha: 0.7,
  });
  hud.addChild(title, hint);
  app.stage.addChild(hud);

  const layout = (): void => {
    const width = app.screen.width;
    const margin = clamp(24, width * 0.05, 64);
    const titleSize = clamp(40, width * 0.07, 96);

    title.text = localizer.format('app-title');
    title.style.fontSize = titleSize;
    title.style.letterSpacing = -0.02 * titleSize;
    title.style.wordWrapWidth = width - margin * 2;

    hint.text = localizer.format('controls-hint');
    hint.style.fontSize = clamp(13, width * 0.015, 16);
    hint.style.wordWrapWidth = width - margin * 2;
    hint.y = title.height + titleSize * 0.1;

    hud.position.set(margin, margin);
  };

  layout();
  localizer.onChange(layout);
  app.renderer.on('resize', layout);

  return hud;
}
