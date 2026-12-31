import { DirectionalLight, Vector3, View3D } from '@pixi/3d';
import type { Scene3DSource } from '@pixi/3d';
import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';

import type { FigureLook } from '../persist/appearance';
import { walkSpeed } from '../sim/detective';
import { createFigure } from './figure';

/** Radians turned per pixel dragged. */
const turnSpeed = 0.012;
/** The height and width in metres the camera fits in, with a little air around a figure in a hat. */
const framed = { height: 2.3, width: 1.3 };
const aimHeight = 0.98;
const fov = 30;

/** A standalone view of one figure, which the player can drag to turn round. */
export interface FigurePreview {
  readonly view: Container;
  layout(rect: { x: number; y: number; width: number; height: number }): void;
  dress(look: FigureLook): void;
  destroy(): void;
}

export function createFigurePreview(source: Scene3DSource, look: FigureLook): FigurePreview {
  const view = new Container({ label: 'figure-preview' });
  const view3d = new View3D({
    width: 1,
    height: 1,
    background: null,
    environment: { skyColor: 0xaab4dc, groundColor: 0x3a3a48, intensity: 1.2 },
  });
  const light = new DirectionalLight({ color: 0xfff1d8, intensity: 2 });
  light.position.set(-2, 4, 3);
  light.lookAt({ x: 0, y: 1, z: 0 });
  view3d.root.addChild(light);
  const figure = createFigure({ source, parent: view3d.root, label: 'preview', speed: walkSpeed, look });
  figure.model.rotation.y = 0.35;
  view3d.camera.fov = fov;

  const drag = new Graphics({ eventMode: 'static', cursor: 'grab', label: 'figure-turn' });
  let held: { id: number; x: number } | null = null;
  drag.on('pointerdown', (event: FederatedPointerEvent) => {
    held = { id: event.pointerId, x: event.global.x };
  });
  drag.on('globalpointermove', (event: FederatedPointerEvent) => {
    if (held?.id !== event.pointerId) return;
    figure.model.rotation.y += (event.global.x - held.x) * turnSpeed;
    held.x = event.global.x;
  });
  const release = (event: FederatedPointerEvent): void => {
    if (held?.id === event.pointerId) held = null;
  };
  drag.on('pointerup', release);
  drag.on('pointerupoutside', release);
  drag.on('pointercancel', release);
  view.addChild(view3d, drag);

  return {
    view,
    layout({ x, y, width, height }) {
      view.position.set(x, y);
      view.visible = width > 0 && height > 0;
      if (!view.visible) return;
      view3d.setSize(width, height);
      drag.clear();
      drag.hitArea = new Rectangle(0, 0, width, height);
      const needed = Math.max(framed.height, framed.width * (height / width));
      const distance = needed / (2 * Math.tan((fov * Math.PI) / 360));
      view3d.camera.position.set(0, aimHeight + 0.25, distance);
      view3d.camera.lookAt(new Vector3(0, aimHeight, 0));
    },
    dress: (next) => figure.dress(next),
    destroy() {
      view.removeFromParent();
      view3d.destroy();
      view.destroy({ children: true });
    },
  };
}
