import { Container, Graphics, Text, type Application } from 'pixi.js';

import type { FixedClock } from '../sim/clock';
import type { LoopController } from '../sim/loop';
import { tickToClock } from '../sim/time';
import { describeNpc } from './describe';

const speeds = [1, 4, 16];
const colors = [0xff7b7b, 0x4ecdc4, 0xffe66d, 0xc4a7ff, 0xffa45c, 0x8be28b];
const text = { fontFamily: 'monospace', fontSize: 12, fill: 0xf0f0f0 };
const margin = 8;
const pad = 8;
/** Smallest tappable size, in CSS pixels. */
const target = 44;
const panelWidth = 340;

export interface DebugOverlay {
  /** How many times faster than real time the simulation should run. */
  readonly speed: number;
  update(): void;
}

export interface DebugOverlayOptions {
  readonly app: Application;
  readonly loop: LoopController;
  readonly clock: FixedClock;
  /** Where a spot in metres is on screen, or null if it is behind the camera. */
  readonly toScreen: (point: { x: number; y: number; z: number }) => { x: number; y: number } | null;
}

/**
 * A development view of the simulation: the clock with pause and speed controls, what every NPC is
 * doing and why, and the paths they are walking. Opened with the backquote key or its button.
 */
export function createDebugOverlay({ app, loop, clock, toScreen }: DebugOverlayOptions): DebugOverlay {
  const paths = new Graphics({ eventMode: 'none' });
  const tags = new Container({ eventMode: 'none' });
  const panel = new Container({ eventMode: 'static', visible: false });
  const back = new Graphics();
  const buttons = new Container();
  const status = new Text({ style: text });
  const rows = new Map<string, { row: Text; tag: Text }>();
  const triggers = new Text({ style: { ...text, fill: 0xb8b8c8 } });
  panel.addChild(back, buttons, status, triggers);
  let speed = speeds[0];

  function button(label: string, width: number, press: () => void): { root: Container; paint(on: boolean, label?: string): void } {
    const root = new Container({ eventMode: 'static', cursor: 'pointer' });
    const face = new Graphics();
    const caption = new Text({ text: label, style: { ...text, fontSize: 13 } });
    caption.anchor.set(0.5);
    caption.position.set(width / 2, target / 2);
    root.addChild(face, caption);
    root.on('pointertap', press);
    return {
      root,
      paint(on, next = label) {
        face.clear().roundRect(0, 0, width, target, 6).fill({ color: on ? 0x4a5580 : 0x23263a, alpha: 0.95 });
        caption.text = next;
      },
    };
  }

  const toggle = button('debug', target + 12, () => (panel.visible = !panel.visible));
  toggle.paint(false);
  const pause = button('pause', 72, () => (clock.paused = !clock.paused));
  const speedButtons = speeds.map((value) => ({ value, ...button(`${value}×`, target, () => (speed = value)) }));
  [pause, ...speedButtons].reduce((x, { root }) => {
    root.x = x;
    buttons.addChild(root);
    return x + (root === pause.root ? 72 : target) + 6;
  }, 0);

  app.stage.addChild(paths, tags, panel, toggle.root);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Backquote' && !event.repeat) panel.visible = !panel.visible;
  });

  function rowFor(id: string, index: number): { row: Text; tag: Text } {
    let found = rows.get(id);
    if (!found) {
      const fill = colors[index % colors.length];
      const row = new Text({ style: { ...text, fill, wordWrap: true, breakWords: true } });
      const tag = new Text({ text: id, style: { ...text, fill, stroke: { color: 0x000000, width: 3 } } });
      tag.anchor.set(0.5, 0);
      panel.addChild(row);
      tags.addChild(tag);
      found = { row, tag };
      rows.set(id, found);
    }
    return found;
  }

  function drawPaths(): void {
    const { world } = loop;
    const storey = world.level.map?.storeyHeight ?? 0;
    world.npcs.ids.forEach((id, index) => {
      const { tag } = rowFor(id, index);
      const walker = world.npcs.body(id);
      const feet = walker && toScreen(walker.pose);
      tag.visible = !!feet;
      if (!walker || !feet) return;
      tag.position.set(feet.x, feet.y + 2);
      let from: { x: number; y: number } | null = feet;
      for (const { x, z, level } of walker.route) {
        const to = toScreen({ x, y: level * storey + 0.05, z });
        if (from && to) paths.moveTo(from.x, from.y).lineTo(to.x, to.y);
        from = to;
      }
      paths.stroke({ color: colors[index % colors.length], width: 2 });
      const last = from as { x: number; y: number } | null;
      if (walker.route.length && last) paths.circle(last.x, last.y, 4).fill(colors[index % colors.length]);
    });
  }

  function drawPanel(): void {
    const { world } = loop;
    const width = Math.min(panelWidth, app.screen.width - margin * 2);
    pause.paint(clock.paused, clock.paused ? 'play' : 'pause');
    for (const { value, paint } of speedButtons) paint(value === speed);
    buttons.position.set(pad, pad);
    status.text = `loop ${loop.loopNumber}  ${world.clock}  ends ${tickToClock(world.level.time, loop.endsAt)}`;
    status.position.set(pad, buttons.y + target + 6);
    let y = status.y + status.height + 6;
    world.npcs.ids.forEach((id, index) => {
      const { row } = rowFor(id, index);
      row.style.wordWrapWidth = width - pad * 2;
      row.text = describeNpc(id, world.npcs.report(id));
      row.position.set(pad, y);
      y += row.height + 4;
    });
    triggers.text = world.triggers.fired
      .slice(-4)
      .map(({ tick, trigger }) => `${tickToClock(world.level.time, tick)} ${trigger}`)
      .join('\n');
    triggers.position.set(pad, y);
    y += triggers.height + pad;
    back.clear().roundRect(0, 0, width, y, 8).fill({ color: 0x0b0d16, alpha: 0.82 });
    // Below the pause button and above the debug toggle, shrunk to fit short screens such as a phone on its side.
    const top = margin + target + 40;
    panel.scale.set(Math.min(1, (app.screen.height - top - margin * 2 - target) / y));
    panel.position.set(app.screen.width - width * panel.scale.x - margin, top);
  }

  return {
    get speed() {
      return speed;
    },
    update() {
      paths.clear();
      paths.visible = tags.visible = panel.visible;
      toggle.root.position.set(app.screen.width - target - 12 - margin, app.screen.height - target - margin);
      if (!panel.visible) return;
      drawPaths();
      drawPanel();
    },
  };
}
