import { Container, Graphics, Rectangle, type Application, type FederatedPointerEvent } from 'pixi.js';

import { TapTracker } from '../../input/gestures';
import { minTouchTarget, safeRect, type Insets } from './layout';
import { theme } from './theme';

/** A round icon button pinned to the top-right corner, clear of notches. Higher rows sit below row 0. */
export function createCornerButton(
  app: Application,
  insets: () => Insets,
  name: string,
  icon: (graphics: Graphics, centre: number) => void,
  onTap: () => void,
  row = 0,
): Container {
  const button = new Container({ eventMode: 'static', cursor: 'pointer', label: name });
  const face = new Graphics();
  const half = minTouchTarget / 2;
  face.circle(half, half, half - 1).fill({ color: theme.panel, alpha: 0.8 }).stroke({ color: theme.edge, width: 1 });
  icon(face, half);
  button.addChild(face);
  button.hitArea = new Rectangle(0, 0, minTouchTarget, minTouchTarget);

  const taps = new TapTracker();
  button.on('pointerdown', (event: FederatedPointerEvent) => {
    if (event.button === 0) taps.down(event.pointerId, event.global.x, event.global.y, event.pointerType);
  });
  button.on('pointerupoutside', (event: FederatedPointerEvent) => taps.cancel(event.pointerId));
  button.on('pointertap', (event: FederatedPointerEvent) => {
    if (taps.up(event.pointerId, event.global.x, event.global.y)) onTap();
  });
  app.stage.addChild(button);

  const place = (): void => {
    const area = safeRect(app.screen.width, app.screen.height, insets());
    button.position.set(area.x + area.width - minTouchTarget, area.y + row * (minTouchTarget + theme.gap));
  };
  place();
  app.renderer.on('resize', place);
  return button;
}

/** A closed notebook with its spine on the left. */
export function notebookIcon(graphics: Graphics, centre: number): void {
  graphics
    .roundRect(centre - 9, centre - 11, 18, 22, 2)
    .stroke({ color: theme.ink, width: 2 })
    .moveTo(centre - 4, centre - 11)
    .lineTo(centre - 4, centre + 11)
    .stroke({ color: theme.ink, width: 1.5 })
    .moveTo(centre, centre - 4)
    .lineTo(centre + 5, centre - 4)
    .moveTo(centre, centre + 1)
    .lineTo(centre + 5, centre + 1)
    .stroke({ color: theme.muted, width: 1.5 });
}

/** Two upright bars. */
export function pauseIcon(graphics: Graphics, centre: number): void {
  graphics
    .rect(centre - 7, centre - 8, 5, 16)
    .rect(centre + 2, centre - 8, 5, 16)
    .fill(theme.ink);
}
