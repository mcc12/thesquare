import type { Container } from 'pixi.js';

import type { Direction } from './engine/sim/detective';
import type { LoopController, LoopOutcome } from './engine/sim/loop';

/** What the browser tests can read. Only builds made with `--mode e2e` have it. */
export interface TestHook {
  detective(): { x: number; y: number; z: number; moving: boolean } | null;
  /** The way the camera looks across the ground; longer when it is further away. */
  heading(): Direction;
  /** Where an NPC is, or null while they are off the block. */
  npcPosition(id: string): { x: number; z: number } | null;
  /** The tasks an NPC has switched to this loop, in order, with null for going idle. */
  npcTasks(id: string): (string | null)[];
  /** The game's clock time, such as "23:12". */
  clock(): string;
  /** Sends the detective to a map marker. */
  walkTo(marker: string): void;
  /** Runs the loop on to a clock time such as "23:12", so tests need not wait for it. */
  skipTo(clock: string): void;
  /** The centre of the showing button with this label, in page pixels, so tests can tap the canvas. */
  buttonCentre(label: string): { x: number; y: number } | null;
}

declare global {
  interface Window {
    testHook?: TestHook;
  }
}

export function installTestHook(
  loop: LoopController,
  step: () => LoopOutcome | null,
  heading: () => Direction,
  stage: Container,
): void {
  window.testHook = {
    buttonCentre(label) {
      const find = (node: Container): Container | null => {
        if (!node.visible) return null;
        if (node.label === label && node.eventMode === 'static') return node;
        for (const child of node.children) {
          const found = find(child);
          if (found) return found;
        }
        return null;
      };
      const button = find(stage);
      if (!button) return null;
      const { x, y, width, height } = button.getBounds();
      return { x: x + width / 2, y: y + height / 2 };
    },
    detective() {
      const detective = loop.world.detective;
      if (!detective) return null;
      const { x, y, z } = detective.pose;
      return { x, y, z, moving: detective.moving };
    },
    heading,
    clock: () => loop.world.clock,
    npcPosition(id) {
      const body = loop.world.npcs.body(id);
      return body ? { x: body.pose.x, z: body.pose.z } : null;
    },
    npcTasks(id) {
      return loop.world.npcs.switches.filter((change) => change.npc === id).map((change) => change.to);
    },
    walkTo(marker) {
      const target = loop.world.detective?.grid.spot(marker);
      if (!target) throw new Error(`Nowhere called ${marker}`);
      loop.world.input({ type: 'walk-to', target });
    },
    skipTo(clock) {
      while (loop.world.clock !== clock) {
        if (step()) throw new Error(`The loop ended before ${clock}`);
      }
    },
  };
}
