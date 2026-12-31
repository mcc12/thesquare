import { Container, Graphics, Text } from 'pixi.js';

import type { Notebook } from './engine/notebook/notebook';
import type { Direction } from './engine/sim/detective';
import type { LoopController } from './engine/sim/loop';

/** What the browser tests can read. Only builds made with `--mode e2e` have it. */
export interface TestHook {
  detective(): { x: number; y: number; z: number; moving: boolean } | null;
  /** The way the camera looks across the ground; longer when it is further away. */
  heading(): Direction;
  /** Where an NPC is, or null while they are off the block. */
  npcPosition(id: string): { x: number; z: number } | null;
  /** The tasks an NPC has switched to this loop, in order, with null for going idle. */
  npcTasks(id: string): (string | null)[];
  /** Where an NPC's head is on screen, or null while they aren't drawn, so tests can tap them. */
  headOf(id: string): { x: number; y: number } | null;
  /** The game's clock time, such as "23:12". */
  clock(): string;
  /** Sends the detective to a map marker. */
  walkTo(marker: string): void;
  /** Runs the loop on to a clock time such as "23:12", so tests need not wait for it. */
  skipTo(clock: string): void;
  /** The centre of the showing button with this label, in page pixels, so tests can tap the canvas. */
  buttonCentre(label: string): { x: number; y: number } | null;
  /** Which loop this is, starting at 1. */
  loopNumber(): number;
  /** Runs the loop to its end, which brings up the reset screen. */
  finishLoop(): void;
  /** How many entries the notebook holds. */
  notes(): number;
  /** The notice showing, or null. */
  notice(): string | null;
}

declare global {
  interface Window {
    testHook?: TestHook;
  }
}

export interface TestHookOptions {
  readonly loop: LoopController;
  readonly notebook: Notebook;
  /** Runs one tick as the game does, saving and showing the reset screen when the loop ends. */
  readonly step: () => void;
  readonly heading: () => Direction;
  readonly headOf: (id: string) => { x: number; y: number } | null;
  readonly stage: Container;
}

export function installTestHook({ loop, notebook, step, heading, headOf, stage }: TestHookOptions): void {
  window.testHook = {
    headOf(id) {
      const head = headOf(id);
      return head && { x: head.x, y: head.y };
    },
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
      const bounds = button.getBounds();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      // Scrolled out of a screen's window, so a tap there would hit something else. Masks have no
      // bounds of their own, so this asks what was drawn into them.
      for (let node = button.parent; node; node = node.parent) {
        const mask = node.mask;
        if (!(mask instanceof Graphics)) continue;
        const local = mask.toLocal({ x, y });
        if (!mask.context.bounds.containsPoint(local.x, local.y)) return null;
      }
      return { x, y };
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
        if (loop.outcome) throw new Error(`The loop ended before ${clock}`);
        step();
      }
    },
    loopNumber: () => loop.loopNumber,
    finishLoop() {
      while (!loop.outcome) step();
    },
    notes: () => notebook.entries.length,
    notice() {
      const view = stage.getChildByLabel('notices');
      const label = view?.visible ? view.children.find((child) => child instanceof Text) : undefined;
      return label ? label.text : null;
    },
  };
}
