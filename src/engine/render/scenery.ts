import { Container3D, Geometry3D, Material3D, Mesh3D, PointLight } from '@pixi/3d';

import type { BlockMap } from '../nav/map';
import { ticksPerSecond } from '../sim/time';
import type { World } from '../sim/world';
import { blockSizes, meshArrays, type Box, type Vec3 } from './blockModel';
import { props, type PropKind, type PropMaterial, type PropPart } from './props';
import { isDrawn } from './visibility';

/** Set dressing a story places in the world. It is only looked at; nobody bumps into it. */
export interface SceneryDefinition {
  /** A ready-made prop, or else give `parts`. */
  readonly kind?: PropKind;
  readonly parts?: readonly PropPart[];
  /** Where it stands, offset in metres. */
  readonly marker?: string;
  /** Or a spot on a floor, in metres from the map's north-west corner. */
  readonly at?: { readonly level: number; readonly x: number; readonly z: number };
  /** Or whose heels it follows. */
  readonly follow?: string;
  readonly offset?: { readonly x: number; readonly y?: number; readonly z: number };
  /** Quarter turns, for dressing placed with `at`. */
  readonly turn?: 0 | 1 | 2 | 3;
  /** The building it is fixed to the outside of, so it goes when that is cut away. */
  readonly building?: string;
  /** Whether it is there now; always, if not given. */
  readonly show?: (world: World) => boolean;
  /** How far along x it is from where it stands, in metres, for something pulling up. */
  readonly slide?: (world: World, alpha: number) => number;
  /**
   * Drives it along x from `at`, coming round from `to` back to `from`, and stopping for anyone
   * in the way. Speed is in metres a second of game time.
   */
  readonly cruise?: { readonly from: number; readonly to: number; readonly speed: number };
}

type MaterialOptions = NonNullable<ConstructorParameters<typeof Material3D>[0]>;

const neon = (color: number): MaterialOptions => ({ baseColor: 0x14080a, emissive: { color, strength: 2.4 } });

const looks: Record<PropMaterial, MaterialOptions> = {
  body: { baseColor: 0x23262e, metallic: 0.4, roughness: 0.4 },
  dark: { baseColor: 0x0d0e11 },
  wood: { baseColor: 0x6a4a32 },
  metal: { baseColor: 0x70747e, metallic: 0.6, roughness: 0.45 },
  red: { baseColor: 0x8a1c22, emissive: { color: 0x5a0d10, strength: 0.6 } },
  amber: { baseColor: 0x3a2508, emissive: { color: 0xffb54d, strength: 1.6 } },
  lamp: { baseColor: 0x3a2508, emissive: { color: 0xffac3d, strength: 2.4 } },
  glass: { baseColor: 0x1b2230, roughness: 0.25 },
  fur: { baseColor: 0x8a7458 },
  fire: { baseColor: 0x401204, emissive: { color: 0xff5a14, strength: 2.2 } },
  flame: { baseColor: 0x402a04, emissive: { color: 0xffc04d, strength: 2.6 } },
  white: { baseColor: 0xc8c2b4 },
  green: { baseColor: 0x2e5a3c },
  teal: { baseColor: 0x1f6a68 },
  paving: { baseColor: 0x646872, roughness: 0.55 },
  rug: { baseColor: 0x5e1c24 },
  'neon-red': neon(0xff3b46),
  'neon-teal': neon(0x3fe0d0),
  'neon-amber': neon(0xffb54d),
};
const glowing = new Set<PropMaterial>(['fire', 'flame', 'amber', 'lamp', 'neon-red', 'neon-teal', 'neon-amber']);
/** How far behind its owner a follower trots. */
const heel = 0.7;
/** How far up a lamp post its light is. */
const lampHeight = 3.45;

export interface Scenery {
  /** `cut` names the buildings currently cut away; `people` are where everyone on the block stands. */
  update(world: World, alpha: number, elapsedMs: number, cut: ReadonlySet<string>, people: readonly Vec3[]): void;
}

/** How far ahead of its middle a driver looks, and how far to either side. */
const lookAhead = 5;
const laneReach = 1.2;

/** A box turned about its origin in quarter turns, then moved. */
function placedBox({ min, max }: Box, turn: number, x: number, y: number, z: number): Box {
  let [x0, z0, x1, z1] = [min.x, min.z, max.x, max.z];
  for (let i = 0; i < turn; i++) [x0, z0, x1, z1] = [z0, -x1, z1, -x0];
  return { min: { x: x + x0, y: y + min.y, z: z + z0 }, max: { x: x + x1, y: y + max.y, z: z + z1 } };
}

interface Batch {
  readonly area: string | undefined;
  readonly building: string | undefined;
  readonly material: PropMaterial;
  readonly boxes: Box[];
}

export function createScenery(root: Container3D, map: BlockMap, scenery: readonly SceneryDefinition[]): Scenery {
  const materials = new Map<PropMaterial, Material3D>();
  const materialFor = (name: PropMaterial): Material3D => {
    let made = materials.get(name);
    if (!made) {
      made = new Material3D({ roughness: 0.9, ...looks[name] });
      materials.set(name, made);
    }
    return made;
  };
  const meshOf = (material: PropMaterial, boxes: Box[]): Mesh3D => {
    const flat = boxes.every((box) => box.max.y - box.min.y < 0.05);
    return new Mesh3D({
      geometry: new Geometry3D(meshArrays(boxes)),
      material: materialFor(material),
      castShadow: !flat && !glowing.has(material),
      receiveShadow: true,
    });
  };
  const partsOf = (definition: SceneryDefinition): readonly PropPart[] =>
    definition.parts ?? (definition.kind ? props[definition.kind]() : []);

  // Dressing that never moves or changes shares a mesh per room and material, to keep draw calls low.
  const shared = new Map<string, Batch>();
  const fixed = (definition: SceneryDefinition) =>
    definition.at !== undefined && definition.show === undefined && definition.cruise === undefined;
  for (const definition of scenery.filter(fixed)) {
    const { level, x, z } = definition.at!;
    const { x: dx = 0, y: dy = 0, z: dz = 0 } = definition.offset ?? {};
    const floor = map.floors.find((candidate) => candidate.level === level);
    const cell = floor?.cells[Math.floor(z / map.cellSize) * map.columns + Math.floor(x / map.cellSize)];
    const area = definition.building === undefined && cell?.kind === 'floor' ? cell.area : undefined;
    for (const { material, box } of partsOf(definition)) {
      const key = `${area ?? ''}|${definition.building ?? ''}|${material}`;
      let batch = shared.get(key);
      if (!batch) shared.set(key, (batch = { area, building: definition.building, material, boxes: [] }));
      const y = level * map.storeyHeight + blockSizes.lift + dy;
      batch.boxes.push(placedBox(box, definition.turn ?? 0, x + dx, y, z + dz));
    }
  }
  const still = [...shared.values()].map((batch) => ({ ...batch, mesh: root.addChild(meshOf(batch.material, batch.boxes)) }));

  /** Where dressing that names a marker or a spot stands. */
  const standing = ({ marker: name, at, offset }: SceneryDefinition): Vec3 | null => {
    if (name !== undefined) {
      const marker = map.markers.get(name);
      if (!marker) throw new Error(`Scenery marker ${name} is not on the map`);
      const { x = 0, y = 0, z = 0 } = offset ?? {};
      return {
        x: (marker.column + 0.5) * map.cellSize + x,
        y: marker.level * map.storeyHeight + blockSizes.lift + y,
        z: (marker.row + 0.5) * map.cellSize + z,
      };
    }
    return at ? { x: at.x, y: at.level * map.storeyHeight + blockSizes.lift, z: at.z } : null;
  };
  for (const definition of scenery.filter((candidate) => candidate.kind === 'lamp-post')) {
    const foot = standing(definition);
    if (!foot) continue;
    const position = { x: foot.x, y: foot.y + lampHeight, z: foot.z };
    root.addChild(new PointLight({ color: 0xffb860, intensity: 45, range: 8, position }));
  }

  const placed = scenery.filter((definition) => !fixed(definition)).map((definition) => {
    const group = root.addChild(new Container3D());
    const parts = partsOf(definition);
    for (const material of new Set(parts.map((part) => part.material))) {
      group.addChild(meshOf(material, parts.filter((part) => part.material === material).map((part) => part.box)));
    }
    const light =
      definition.kind === 'fire' ? group.addChild(new PointLight({ color: 0xff7a2a, intensity: 12, range: 7, position: { x: 0, y: 1.2, z: 0 } })) : null;
    const position = standing(definition);
    if (position) group.position.set(position.x, position.y, position.z);
    group.rotation.y = ((definition.turn ?? 0) * Math.PI) / 2;
    return { definition, group, light, home: group.position.x, driven: { world: null as World | null, at: 0 } };
  });

  /** Indoor dressing shows as the people there would, and not above the floor the detective is on. */
  const inSight = (area: string, viewer: string): boolean => {
    const info = map.areas.get(area)!;
    const from = map.areas.get(viewer);
    return isDrawn(map, area, viewer) && !(info.building && info.building === from?.building && info.level > from.level);
  };

  let time = 0;
  return {
    update(world, alpha, elapsedMs, cut, people) {
      time += elapsedMs / 1000;
      const viewer = world.detective?.place;
      for (const { area, building, mesh } of still) {
        mesh.visible = building ? !cut.has(building) : !area || !viewer || inSight(area, viewer);
      }
      for (const { definition, group, light, home, driven } of placed) {
        const body = definition.follow === undefined ? null : world.npcs.body(definition.follow);
        const followed =
          definition.follow === undefined || (!!body && !!world.detective && isDrawn(map, body.place, world.detective.place));
        const shown = followed && (definition.show?.(world) ?? true);
        group.visible = shown;
        if (light) light.intensity = shown ? 10 + Math.sin(time * 17) * 2 + Math.sin(time * 7.3) * 1.5 : 0;
        if (!shown) continue;
        if (definition.slide) group.position.x = home + definition.slide(world, alpha);
        if (definition.cruise) {
          const { from, to, speed } = definition.cruise;
          const now = world.elapsed + alpha;
          const way = Math.sign(to - from);
          const { x, y, z } = group.position;
          if (driven.world !== world) {
            group.position.x = home;
          } else if (
            !people.some(
              (person) =>
                Math.abs(person.z - z) < laneReach &&
                Math.abs(person.y - y) < 1 &&
                (person.x - x) * way > 0 &&
                (person.x - x) * way < lookAhead,
            )
          ) {
            const next = x + (way * speed * Math.max(0, now - driven.at)) / ticksPerSecond;
            group.position.x = (next - to) * way > 0 ? from : next;
          }
          driven.world = world;
          driven.at = now;
        }
        if (light) group.scale.set(1, 1 + Math.sin(time * 13) * 0.08 + Math.sin(time * 5.1) * 0.06, 1);
        if (body) {
          const { previous, pose } = body;
          const yaw = Math.atan2(pose.facing.x, pose.facing.z);
          group.position.set(
            previous.x + (pose.x - previous.x) * alpha - pose.facing.x * heel,
            pose.y + blockSizes.lift + (body.moving ? Math.abs(Math.sin(time * 14)) * 0.06 : 0),
            previous.z + (pose.z - previous.z) * alpha - pose.facing.z * heel,
          );
          // Props lie along x, so facing along z is a quarter turn on.
          group.rotation.y = yaw - Math.PI / 2;
        }
      }
    },
  };
}
