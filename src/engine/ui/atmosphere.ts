import { Container, FillGradient, Graphics, type Application } from 'pixi.js';

const drops = 110;
const fallPerSecond = 1.3;
const slant = 0.18;

export interface Atmosphere {
  /** Moves the rain on by `elapsedMs`; `raining` is false indoors. */
  update(elapsedMs: number, raining: boolean): void;
}

/** A spread of starting points that looks random but is the same every time. */
const scatter = (index: number, step: number): number => (index * step) % 1;

/** Rain and darkened corners over the block, under the rest of the screen. */
export function createAtmosphere(app: Application): Atmosphere {
  const view = new Container({ label: 'atmosphere', eventMode: 'none' });
  const rain = new Graphics();
  const vignette = new Graphics();
  view.addChild(rain, vignette);
  app.stage.addChild(view);

  const shade = new FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0.3,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.72,
    colorStops: [
      { offset: 0, color: 'rgba(0, 0, 0, 0)' },
      { offset: 1, color: 'rgba(0, 0, 0, 0.35)' },
    ],
    textureSpace: 'local',
  });
  const frame = (): void => {
    vignette.clear().rect(0, 0, app.screen.width, app.screen.height).fill(shade);
  };
  frame();
  app.renderer.on('resize', frame);

  let fallen = 0;
  return {
    update(elapsedMs, raining) {
      rain.visible = raining;
      if (!raining) return;
      fallen = (fallen + (elapsedMs / 1000) * fallPerSecond) % 1;
      const { width, height } = app.screen;
      rain.clear();
      for (let i = 0; i < drops; i++) {
        const x = scatter(i, 0.618034) * (width + height * slant) - height * slant;
        const y = ((scatter(i, 0.754878) + fallen * (1 + (i % 3))) % 1) * (height + 30) - 30;
        const length = 12 + (i % 4) * 4;
        rain.moveTo(x + y * slant, y).lineTo(x + (y + length) * slant, y + length);
      }
      rain.stroke({ color: 0xaab4d0, width: 1, alpha: 0.16 });
    },
  };
}
