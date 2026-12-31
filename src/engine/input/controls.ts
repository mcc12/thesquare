import type { Application, Container, FederatedPointerEvent } from 'pixi.js';

import { TapTracker } from './gestures';
import { isWalkKey, type WalkKeys } from './walkKeys';

/**
 * Listens for the player's taps and walking keys. Presses are taken from the 3D view alone, so
 * the HUD and screens drawn over it swallow their own taps, and keys are ignored while `blocked`.
 * `onTap` gets the screen position of each tap.
 */
export function attachControls(
  app: Application,
  view: Container,
  keys: WalkKeys,
  blocked: () => boolean,
  onTap: (screen: { x: number; y: number }) => void,
): void {
  const taps = new TapTracker();
  view.eventMode = 'static';
  view.on('pointerdown', (event: FederatedPointerEvent) => {
    if (event.button === 0) taps.down(event.pointerId, event.global.x, event.global.y, event.pointerType);
  });

  // Moves and releases come from the window, which still hears them outside the view.
  const screen = { x: 0, y: 0 };
  const locate = (event: PointerEvent): void => app.renderer.events.mapPositionToPoint(screen, event.clientX, event.clientY);
  window.addEventListener('pointermove', (event) => {
    locate(event);
    taps.move(event.pointerId, screen.x, screen.y);
  });
  window.addEventListener('pointerup', (event) => {
    locate(event);
    const tapped = taps.up(event.pointerId, screen.x, screen.y);
    if (tapped && !blocked()) onTap(tapped);
  });
  window.addEventListener('pointercancel', (event) => taps.cancel(event.pointerId));

  // Pixi hears the wheel passively, so without this a trackpad pinch would zoom the page too.
  app.canvas.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });

  window.addEventListener('keydown', (event) => {
    if (blocked() || !isWalkKey(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    keys.press(event.code);
  });
  window.addEventListener('keyup', (event) => keys.release(event.code));
  window.addEventListener('blur', () => keys.clear());
}
