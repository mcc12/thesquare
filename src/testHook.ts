import type { Direction } from './engine/sim/detective';
import type { LoopController } from './engine/sim/loop';

/** What the browser tests can read. Only builds made with `--mode e2e` have it. */
export interface TestHook {
  detective(): { x: number; y: number; z: number; moving: boolean } | null;
  /** The way the camera looks across the ground; longer when it is further away. */
  heading(): Direction;
}

declare global {
  interface Window {
    testHook?: TestHook;
  }
}

export function installTestHook(loop: LoopController, heading: () => Direction): void {
  window.testHook = {
    detective() {
      const detective = loop.world.detective;
      if (!detective) return null;
      const { x, y, z } = detective.pose;
      return { x, y, z, moving: detective.moving };
    },
    heading,
  };
}
