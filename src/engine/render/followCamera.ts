import { Vector3, type View3D } from '@pixi/3d';
import { OrbitCamera } from '@pixi/3d/extras';
import type { Ticker } from 'pixi.js';

import type { Direction } from '../sim/detective';
import type { Vec3 } from './blockModel';

/**
 * How far the player can move the camera. It never looks straight down, which would leave the
 * walking keys without a "forward", nor drops low enough to lose the street behind the walls.
 */
const limits = { minDistance: 6, maxDistance: 40, minPolarAngle: 0.25, maxPolarAngle: 1.2 };
/** Where the camera starts: south of the detective, tilted this far from straight down. */
const start = { distance: 24, polarAngle: 0.7 };
/** The camera aims at the detective's chest rather than their feet. */
const aimHeight = 1.2;

export interface FollowCamera {
  /** Moves with the detective, keeping whatever angle and zoom the player chose. */
  follow(detective: Vec3): void;
  update(ticker: Ticker): void;
  /** The way the camera looks across the ground. */
  heading(): Direction;
}

/** A camera that follows the detective. Dragging rotates it; the wheel or a pinch zooms. */
export function createFollowCamera(view: View3D, detective: Vec3): FollowCamera {
  const camera = view.camera;
  camera.near = 0.3;
  camera.far = 300;
  const focus = new Vector3(detective.x, detective.y + aimHeight, detective.z);
  camera.position.set(
    focus.x,
    focus.y + start.distance * Math.cos(start.polarAngle),
    focus.z + start.distance * Math.sin(start.polarAngle),
  );
  const orbit = new OrbitCamera({ view, target: focus, enableDamping: true, enablePan: false, autoUpdate: false, ...limits });
  const delta = new Vector3();

  return {
    follow({ x, y, z }) {
      delta.set(x - focus.x, y + aimHeight - focus.y, z - focus.z);
      focus.add(delta);
      orbit.target.add(delta);
      camera.position.add(delta);
    },
    update(ticker) {
      orbit.update(ticker);
    },
    heading() {
      return { x: orbit.target.x - camera.position.x, z: orbit.target.z - camera.position.z };
    },
  };
}
