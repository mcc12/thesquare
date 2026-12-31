import { Box as Bounds, DirectionalLight, Model3D, PointLight, View3D } from '@pixi/3d';
import type { AnimationState, Scene3DSource } from '@pixi/3d';
import { Assets, type Application, type Ticker } from 'pixi.js';

import type { BlockMap } from '../nav/map';
import { NavGrid, type NavPoint } from '../nav/path';
import { walkSpeed, type Direction } from '../sim/detective';
import type { World } from '../sim/world';
import { blockSizes, buildBlockModel, type BlockModel } from './blockModel';
import { cutaway, shownPieces, type Cutaway } from './cutaway';
import { figurePose } from './figurePose';
import { createFollowCamera } from './followCamera';
import { pickBlock, walkTargetAt } from './pick';
import { createPieceMeshes } from './pieceMeshes';

const lampColor = 0xffb54d;
const fadeMs = 200;
/** The walk clip covers about 1.5 m a cycle, so it plays at walking pace and the feet don't slide. */
const walkStride = 1.5;

export interface BlockScene {
  readonly view: View3D;
  readonly model: BlockModel;
  /** Draws the world between its last two ticks, `alpha` of the way to the latest. */
  update(world: World, alpha: number, ticker: Ticker): void;
  /** Where a click or tap at this screen position asks the detective to walk, if anywhere. */
  walkTargetAt(screen: { x: number; y: number }): NavPoint | null;
  /** The way the camera looks across the ground, for walking with keys. */
  heading(): Direction;
}

/**
 * The block in grey-box under a moonlit sky (technical spec section 10), with the detective
 * walking it and the camera following them.
 */
export async function createBlockScene(app: Application, map: BlockMap): Promise<BlockScene> {
  const model = buildBlockModel(map);
  const view = new View3D({
    autoResize: true,
    shadowQuality: 'high',
    environment: { skyColor: 0x4a5580, groundColor: 0x1a1a24, intensity: 0.9 },
  });
  app.stage.addChild(view);

  const meshes = createPieceMeshes(view.root, model);
  let cut: Cutaway = { cuts: meshes.pieces.map(() => 'solid'), top: 0 };
  meshes.show(cut);
  for (const { position: { x, y, z } } of model.lamps) {
    view.root.addChild(new PointLight({ color: lampColor, intensity: 7, range: 8, position: { x, y: y - 0.2, z } }));
  }

  const { min, max } = model.bounds;
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const moon = new DirectionalLight({
    color: 0xc4d0ff,
    intensity: 1.6,
    castShadow: true,
    shadow: { bounds: Bounds.fromCenterSize(center, { x: max.x - min.x + 8, y: max.y - min.y + 8, z: max.z - min.z + 8 }) },
  });
  moon.position.set(center.x - 30, center.y + 60, center.z + 40);
  moon.lookAt(center);
  view.root.addChild(moon);

  const source = await Assets.load<Scene3DSource>(`${import.meta.env.BASE_URL}models/figure.glb`);
  const figure = new Model3D({ source, autoPlay: 'idle', label: 'detective', parent: view.root });
  // A faint light overhead keeps the detective readable against the dark street.
  const glow = new PointLight({ color: 0xdfe6ff, intensity: 3, range: 4 });
  view.root.addChild(glow);
  for (const hat of ['hatFedora', 'hatCap']) {
    const node = figure.getChildByLabel(hat, true);
    if (node) node.visible = hat === 'hatFedora';
  }
  const idle: AnimationState | undefined = figure.player?.getState('idle');
  const walk: AnimationState | undefined = figure.player?.getState('walk');
  if (walk) {
    walk.weight = 0;
    walk.loop = true;
    walk.animationSpeed = walkSpeed / walkStride;
  }
  let walking = 0;

  const start = map.start.marker;
  const camera = createFollowCamera(view, {
    x: (start.column + 0.5) * map.cellSize,
    y: start.level * map.storeyHeight,
    z: (start.row + 0.5) * map.cellSize,
  });
  const grid = new NavGrid(map);

  return {
    view,
    model,
    walkTargetAt(screen) {
      const { origin, direction } = view.screenToRay(screen);
      // Only what is drawn can be clicked, so clicks reach into whatever has been cut away.
      const hit = pickBlock(shownPieces(model.pieces, cut), origin, direction);
      return hit && walkTargetAt(grid, hit, direction);
    },
    heading: camera.heading,
    update(world, alpha, ticker) {
      const detective = world.detective;
      if (!detective) {
        camera.update(ticker);
        return;
      }
      const placed = figurePose(detective.previous, detective.pose, alpha, model.ladders);
      figure.position.set(placed.x, placed.y + blockSizes.lift, placed.z);
      figure.rotation.y = placed.yaw;
      glow.position.set(placed.x, placed.y + 2.4, placed.z);

      const step = ticker.deltaMS / fadeMs;
      walking = Math.min(1, Math.max(0, walking + (detective.moving ? step : -step)));
      if (idle && walk) {
        if (walking > 0 && !walk.playing) walk.gotoAndPlay(0);
        if (walking < 1 && !idle.playing) idle.gotoAndPlay(0);
        walk.weight = walking;
        idle.weight = 1 - walking;
        if (walking === 0) walk.stop();
        if (walking === 1) idle.stop();
      }

      camera.follow(placed);
      camera.update(ticker);
      const building = map.areas.get(detective.place)?.building;
      cut = cutaway(meshes.pieces, { detective: placed, camera: view.camera.position, building }, map.storeyHeight);
      meshes.show(cut);
    },
  };
}
