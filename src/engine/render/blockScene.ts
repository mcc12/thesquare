import { Box as Bounds, Container3D, DirectionalLight, Geometry3D, Material3D, Mesh3D, Model3D, PointLight, Vector3, View3D } from '@pixi/3d';
import type { AnimationState, Scene3DSource } from '@pixi/3d';
import { OrbitCamera } from '@pixi/3d/extras';
import { Assets, type Application, type Ticker } from 'pixi.js';

import type { BlockMap } from '../nav/map';
import { NavGrid, type NavPoint } from '../nav/path';
import { walkSpeed, type Direction } from '../sim/detective';
import type { World } from '../sim/world';
import { blockSizes, buildBlockModel, isFlat, meshArrays, type BlockMaterial, type BlockModel, type BlockPiece } from './blockModel';
import { figurePose } from './figurePose';
import { pickBlock, walkTargetAt } from './pick';

type MaterialOptions = NonNullable<ConstructorParameters<typeof Material3D>[0]>;

/** Night-time grey-box colours (technical spec section 10): near-grey, with amber only for light. */
const looks: Record<BlockMaterial, MaterialOptions> = {
  ground: { baseColor: 0x0f1116 },
  pavement: { baseColor: 0x3b3e46 },
  floor: { baseColor: 0x54463a },
  roof: { baseColor: 0x2b2d33 },
  wall: { baseColor: 0x6c6f77 },
  facade: { baseColor: 0x585b63 },
  trim: { baseColor: 0x7a5c3a },
  glass: { baseColor: 0x1b2230, roughness: 0.25 },
  'lit-glass': { baseColor: 0x3a2508, roughness: 0.4, emissive: { color: 0xffb54d, strength: 1.4 } },
  stair: { baseColor: 0x5e5044 },
  metal: { baseColor: 0x34363c, metallic: 0.6, roughness: 0.5 },
};
const casts = (material: BlockMaterial, piece: BlockPiece): boolean => !isFlat(piece.box) && !material.includes('glass');
const lampColor = 0xffb54d;
const fadeMs = 200;
/** The walk clip covers about 1.5 m a cycle, so it plays at walking pace and the feet don't slide. */
const walkStride = 1.5;

/** A group of pieces that are cut away together: the same buildings on the same level. */
export const groupKey = (buildings: readonly string[], level: number): string => `${buildings.join('+')}|${level}`;

export interface BlockScene {
  readonly view: View3D;
  readonly model: BlockModel;
  /** The pieces of each building on each level, by `groupKey`, so they can be hidden. */
  readonly groups: ReadonlyMap<string, Container3D>;
  /** Draws the world between its last two ticks, `alpha` of the way to the latest. */
  update(world: World, alpha: number, ticker: Ticker): void;
  /** Where a click or tap at this screen position asks the detective to walk, if anywhere. */
  walkTargetAt(screen: { x: number; y: number }): NavPoint | null;
  /** The way the camera looks across the ground, for walking with keys. */
  heading(): Direction;
}

/**
 * The block in grey-box under a moonlit sky (technical spec section 10), with the detective
 * walking it. The camera orbits and follows the detective for now; milestone 2 gives it limits.
 */
export async function createBlockScene(app: Application, map: BlockMap): Promise<BlockScene> {
  const model = buildBlockModel(map);
  const view = new View3D({
    autoResize: true,
    shadowQuality: 'high',
    environment: { skyColor: 0x4a5580, groundColor: 0x1a1a24, intensity: 0.9 },
  });
  app.stage.addChild(view);

  const materials = new Map<BlockMaterial, Material3D>();
  const materialFor = (material: BlockMaterial): Material3D => {
    let made = materials.get(material);
    if (!made) {
      made = new Material3D({ roughness: 0.9, ...looks[material] });
      materials.set(material, made);
    }
    return made;
  };

  const groups = new Map<string, Container3D>();
  const groupFor = (buildings: readonly string[], level: number): Container3D => {
    const key = groupKey(buildings, level);
    let group = groups.get(key);
    if (!group) {
      group = new Container3D({ label: key });
      view.root.addChild(group);
      groups.set(key, group);
    }
    return group;
  };
  const batches = new Map<string, { group: Container3D; material: BlockMaterial; shadow: boolean; pieces: BlockPiece[] }>();
  for (const piece of model.pieces) {
    const shadow = casts(piece.material, piece);
    const key = `${groupKey(piece.buildings, piece.level)}#${piece.material}#${shadow}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { group: groupFor(piece.buildings, piece.level), material: piece.material, shadow, pieces: [] };
      batches.set(key, batch);
    }
    batch.pieces.push(piece);
  }
  for (const { group, material, shadow, pieces } of batches.values()) {
    const arrays = meshArrays(pieces.map((piece) => piece.box));
    group.addChild(
      new Mesh3D({
        geometry: new Geometry3D(arrays),
        material: materialFor(material),
        castShadow: shadow,
        receiveShadow: true,
        label: material,
      }),
    );
  }

  const lampMaterial = new Material3D({ baseColor: 0x3a2508, emissive: { color: 0xffd89a, strength: 2 } });
  const lampSize = 0.09;
  for (const { position, buildings, level } of model.lamps) {
    const { x, y, z } = position;
    const shade = meshArrays([{ min: { x: x - lampSize, y: y - lampSize, z: z - lampSize }, max: { x: x + lampSize, y: y + lampSize, z: z + lampSize } }]);
    groupFor(buildings, level).addChild(new Mesh3D({ geometry: new Geometry3D(shade), material: lampMaterial, castShadow: false, label: 'lamp' }));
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

  const camera = view.camera;
  camera.near = 0.3;
  camera.far = 300;
  const start = map.start.marker;
  const focus = new Vector3((start.column + 0.5) * map.cellSize, start.level * map.storeyHeight + 1.2, (start.row + 0.5) * map.cellSize);
  camera.position.set(focus.x, focus.y + 22, focus.z + 18);
  const orbit = new OrbitCamera({
    view,
    target: focus,
    enableDamping: true,
    enablePan: false,
    minDistance: 3,
    maxDistance: 40,
    maxPolarAngle: Math.PI / 2 - 0.08,
    autoUpdate: false,
  });
  const delta = new Vector3();
  const grid = new NavGrid(map);
  const hidden = (piece: BlockPiece): boolean => !groups.get(groupKey(piece.buildings, piece.level))?.visible;

  return {
    view,
    model,
    groups,
    walkTargetAt(screen) {
      const { origin, direction } = view.screenToRay(screen);
      const hit = pickBlock(model.pieces, origin, direction, hidden);
      return hit && walkTargetAt(grid, hit, direction);
    },
    heading() {
      return { x: orbit.target.x - camera.position.x, z: orbit.target.z - camera.position.z };
    },
    update(world, alpha, ticker) {
      const detective = world.detective;
      if (detective) {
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

        delta.set(placed.x - focus.x, placed.y + 1.2 - focus.y, placed.z - focus.z);
        focus.add(delta);
        orbit.target.add(delta);
        camera.position.add(delta);
      }
      orbit.update(ticker);
    },
  };
}
