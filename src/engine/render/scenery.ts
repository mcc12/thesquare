import { Container3D, Geometry3D, Material3D, Mesh3D, PointLight } from '@pixi/3d';

import type { BlockMap } from '../nav/map';
import type { World } from '../sim/world';
import { blockSizes, meshArrays } from './blockModel';
import { props, type PropKind, type PropMaterial } from './props';
import { isDrawn } from './visibility';

/** Set dressing a story places in the world. It is only looked at; nobody bumps into it. */
export interface SceneryDefinition {
  readonly kind: PropKind;
  /** Where it stands, offset in metres. */
  readonly marker?: string;
  /** Or whose heels it follows. */
  readonly follow?: string;
  readonly offset?: { readonly x: number; readonly y?: number; readonly z: number };
  /** Whether it is there now; always, if not given. */
  readonly show?: (world: World) => boolean;
}

type MaterialOptions = NonNullable<ConstructorParameters<typeof Material3D>[0]>;

const looks: Record<PropMaterial, MaterialOptions> = {
  body: { baseColor: 0x23262e, metallic: 0.4, roughness: 0.4 },
  dark: { baseColor: 0x0d0e11 },
  wood: { baseColor: 0x4a3a2c },
  metal: { baseColor: 0x50535a, metallic: 0.6, roughness: 0.5 },
  red: { baseColor: 0x8a1c22, emissive: { color: 0x5a0d10, strength: 0.6 } },
  amber: { baseColor: 0x3a2508, emissive: { color: 0xffb54d, strength: 1.6 } },
  glass: { baseColor: 0x1b2230, roughness: 0.25 },
  fur: { baseColor: 0x8a7458 },
  fire: { baseColor: 0x401204, emissive: { color: 0xff5a14, strength: 2.2 } },
  flame: { baseColor: 0x402a04, emissive: { color: 0xffc04d, strength: 2.6 } },
};
/** How far behind its owner a follower trots. */
const heel = 0.7;

export interface Scenery {
  update(world: World, alpha: number, elapsedMs: number): void;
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

  const placed = scenery.map((definition) => {
    const group = root.addChild(new Container3D());
    const parts = props[definition.kind]();
    for (const material of new Set(parts.map((part) => part.material))) {
      const boxes = parts.filter((part) => part.material === material).map((part) => part.box);
      const glows = material === 'fire' || material === 'flame' || material === 'amber';
      group.addChild(
        new Mesh3D({ geometry: new Geometry3D(meshArrays(boxes)), material: materialFor(material), castShadow: !glows, receiveShadow: true }),
      );
    }
    const light =
      definition.kind === 'fire' ? group.addChild(new PointLight({ color: 0xff7a2a, intensity: 12, range: 7, position: { x: 0, y: 1.2, z: 0 } })) : null;
    if (definition.marker !== undefined) {
      const marker = map.markers.get(definition.marker);
      if (!marker) throw new Error(`Scenery marker ${definition.marker} is not on the map`);
      const { x = 0, y = 0, z = 0 } = definition.offset ?? {};
      group.position.set(
        (marker.column + 0.5) * map.cellSize + x,
        marker.level * map.storeyHeight + blockSizes.lift + y,
        (marker.row + 0.5) * map.cellSize + z,
      );
    }
    return { definition, group, light };
  });

  let time = 0;
  return {
    update(world, alpha, elapsedMs) {
      time += elapsedMs / 1000;
      for (const { definition, group, light } of placed) {
        const body = definition.follow === undefined ? null : world.npcs.body(definition.follow);
        const followed =
          definition.follow === undefined || (!!body && !!world.detective && isDrawn(map, body.place, world.detective.place));
        const shown = followed && (definition.show?.(world) ?? true);
        group.visible = shown;
        if (light) light.intensity = shown ? 10 + Math.sin(time * 17) * 2 + Math.sin(time * 7.3) * 1.5 : 0;
        if (!shown) continue;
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
