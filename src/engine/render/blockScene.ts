import { Box as Bounds, DirectionalLight, PointLight, Vector3, View3D } from '@pixi/3d';
import type { Scene3DSource } from '@pixi/3d';
import { Assets, Point, type Application, type Ticker } from 'pixi.js';

import type { BlockMap } from '../nav/map';
import { NavGrid, type NavPoint } from '../nav/path';
import { npcWalkSpeed } from '../npc/controller';
import type { NpcDefinition } from '../npc/types';
import type { FigureLook } from '../persist/appearance';
import { walkSpeed, type Direction } from '../sim/detective';
import type { World } from '../sim/world';
import { blockSizes, buildBlockModel, type BlockModel } from './blockModel';
import { cutaway, shownPieces, type Cutaway } from './cutaway';
import { createFigure } from './figure';
import { createFigurePreview, type FigurePreview } from './figurePreview';
import { createFollowCamera } from './followCamera';
import { pickBlock, walkTargetAt } from './pick';
import { createPieceMeshes, type Tints } from './pieceMeshes';
import { createScenery, type SceneryDefinition } from './scenery';
import { isDrawn } from './visibility';

const lampColor = 0xffb54d;
/** Height above someone's feet where their captions sit, just clear of the hat. */
const headHeight = 2.1;

export interface BlockScene {
  readonly view: View3D;
  readonly model: BlockModel;
  /** Draws the world between its last two ticks, `alpha` of the way to the latest. */
  update(world: World, alpha: number, ticker: Ticker, speaking?: ReadonlySet<string>): void;
  /**
   * Where a click or tap at this screen position asks the detective to walk, if anywhere.
   * `from` is the floor the detective is on, for taps on stairs and ladders.
   */
  walkTargetAt(screen: { x: number; y: number }, from?: number): NavPoint | null;
  /** The way the camera looks across the ground, for walking with keys. */
  heading(): Direction;
  /** Where an NPC's head is on screen, or null if they are not being drawn. */
  headOf(npc: string): { x: number; y: number } | null;
  /** The NPC drawn under this screen position, if any. */
  npcAt(screen: { x: number; y: number }): string | null;
  /** Freezes everyone's animations, as time stands still. */
  hold(held: boolean): void;
  /** Where a spot in metres is on screen, or null if it is behind the camera. */
  toScreen(point: { x: number; y: number; z: number }): { x: number; y: number } | null;
  dressDetective(look: FigureLook): void;
  /** A view of someone dressed this way, for choosing what the detective wears. */
  createFigurePreview(look: FigureLook): FigurePreview;
}

/**
 * The block in grey-box under a moonlit sky (technical spec section 10), with the detective
 * and everyone else walking it and the camera following the detective.
 */
export async function createBlockScene(
  app: Application,
  map: BlockMap,
  people: readonly Pick<NpcDefinition, 'id' | 'look'>[],
  dressing: readonly SceneryDefinition[] = [],
  tints: Tints = {},
): Promise<BlockScene> {
  const model = buildBlockModel(map);
  const view = new View3D({
    autoResize: true,
    shadowQuality: 'high',
    environment: { skyColor: 0x6676aa, groundColor: 0x2a2630, intensity: 1.5 },
  });
  app.stage.addChild(view);

  const meshes = createPieceMeshes(view.root, model, tints);
  let cut: Cutaway = { cuts: meshes.pieces.map(() => 'solid'), top: 0 };
  meshes.show(cut);
  for (const { position: { x, y, z } } of model.lamps) {
    view.root.addChild(new PointLight({ color: lampColor, intensity: 7, range: 8, position: { x, y: y - 0.2, z } }));
  }

  const scenery = createScenery(view.root, map, dressing);
  const { min, max } = model.bounds;
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const moon = new DirectionalLight({
    color: 0xc4d0ff,
    intensity: 2.3,
    castShadow: true,
    shadow: { bounds: Bounds.fromCenterSize(center, { x: max.x - min.x + 8, y: max.y - min.y + 8, z: max.z - min.z + 8 }) },
  });
  moon.position.set(center.x - 30, center.y + 60, center.z + 40);
  moon.lookAt(center);
  view.root.addChild(moon);

  const source = await Assets.load<Scene3DSource>(`${import.meta.env.BASE_URL}models/figure.glb`);
  const figureOf = (label: string, speed: number, look?: NpcDefinition['look']) =>
    createFigure({ source, parent: view.root, label, speed, look: { hair: 'short', ...look } });
  const figure = createFigure({ source, parent: view.root, label: 'detective', speed: walkSpeed });
  const npcs = new Map(people.map(({ id, look }) => [id, figureOf(id, npcWalkSpeed, look)]));
  for (const { model } of npcs.values()) model.visible = false;
  // A faint light overhead keeps the detective readable against the dark street.
  const glow = new PointLight({ color: 0xdfe6ff, intensity: 3, range: 4 });
  view.root.addChild(glow);

  const start = map.start.marker;
  const camera = createFollowCamera(view, {
    x: (start.column + 0.5) * map.cellSize,
    y: start.level * map.storeyHeight,
    z: (start.row + 0.5) * map.cellSize,
  });
  const grid = new NavGrid(map);
  const toScreen = ({ x, y, z }: { x: number; y: number; z: number }) => view.worldToScreen(new Vector3(x, y, z), new Point());
  /** The screen positions of someone's feet and head, or null if they are not being drawn. */
  const onScreen = (npc: string): { feet: { x: number; y: number }; head: { x: number; y: number } } | null => {
    const figure = npcs.get(npc)?.model;
    if (!figure?.visible) return null;
    const { x, y, z } = figure.position;
    const feet = toScreen({ x, y: y - blockSizes.lift, z });
    const head = toScreen({ x, y: y + headHeight - blockSizes.lift, z });
    return feet && head && { feet, head };
  };
  let held = false;

  return {
    view,
    model,
    walkTargetAt(screen, from) {
      const { origin, direction } = view.screenToRay(screen);
      // Only what is drawn can be clicked, so clicks reach into whatever has been cut away.
      const hit = pickBlock(shownPieces([...model.pieces, ...model.tapTargets], cut), origin, direction);
      return hit && walkTargetAt(grid, hit, direction, from);
    },
    heading: camera.heading,
    headOf: (npc) => onScreen(npc)?.head ?? null,
    npcAt(screen) {
      let nearest: { id: string; distance: number } | null = null;
      for (const id of npcs.keys()) {
        const shown = onScreen(id);
        if (!shown) continue;
        const { feet, head } = shown;
        // Generous enough for a fingertip even when someone is small on screen.
        const reach = Math.max(22, Math.hypot(head.x - feet.x, head.y - feet.y) / 4);
        const distance = distanceToSegment(screen, feet, head);
        if (distance <= reach && (!nearest || distance < nearest.distance)) nearest = { id, distance };
      }
      return nearest?.id ?? null;
    },
    hold(value) {
      held = value;
      for (const { model } of [figure, ...npcs.values()]) {
        if (model.player) model.player.autoUpdate = !value;
      }
    },
    toScreen,
    dressDetective: (look) => figure.dress(look),
    createFigurePreview: (look) => createFigurePreview(source, look),
    update(world, alpha, ticker, speaking = new Set()) {
      const detective = world.detective;
      if (!detective) {
        camera.update(ticker);
        return;
      }
      const elapsed = held ? 0 : ticker.deltaMS;
      const placed = figure.place(detective, alpha, model.ladders, elapsed);
      glow.position.set(placed.x, placed.y + 2.4, placed.z);

      for (const [id, npc] of npcs) {
        const body = world.npcs.body(id);
        npc.model.visible = !!body && isDrawn(map, body.place, detective.place);
        if (body) npc.place(body, alpha, model.ladders, elapsed, speaking.has(id));
      }

      camera.follow(placed);
      camera.update(ticker);
      const building = map.areas.get(detective.place)?.building;
      cut = cutaway(meshes.pieces, { detective: placed, camera: view.camera.position, building }, map.storeyHeight);
      meshes.show(cut);
      const gone = new Set(meshes.pieces.flatMap((piece, i) => (cut.cuts[i] === 'solid' ? [] : piece.buildings)));
      const people = [detective.pose];
      for (const id of npcs.keys()) {
        const body = world.npcs.body(id);
        if (body) people.push(body.pose);
      }
      scenery.update(world, alpha, elapsed, gone, people);
    },
  };
}

function distanceToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
