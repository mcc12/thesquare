import { Geometry3D, Material3D, Mesh3D, type Container3D } from '@pixi/3d';

import { isFlat, meshArrays, type BlockMaterial, type BlockModel, type BlockPiece, type Box } from './blockModel';
import { shownBox, type Cutaway } from './cutaway';

type MaterialOptions = NonNullable<ConstructorParameters<typeof Material3D>[0]>;

/** Night-time colours (technical spec section 10): muted, with a wet sheen on the pavement. */
const looks: Record<BlockMaterial, MaterialOptions> = {
  ground: { baseColor: 0x14161d },
  pavement: { baseColor: 0x40454f, roughness: 0.45 },
  floor: { baseColor: 0x6a5846 },
  roof: { baseColor: 0x33353d },
  wall: { baseColor: 0x7a7e88 },
  facade: { baseColor: 0x666a74 },
  trim: { baseColor: 0x9a7448 },
  glass: { baseColor: 0x1b2230, roughness: 0.25 },
  'lit-glass': { baseColor: 0x3a2508, roughness: 0.4, emissive: { color: 0xffb54d, strength: 1.4 } },
  stair: { baseColor: 0x5e5044 },
  metal: { baseColor: 0x34363c, metallic: 0.6, roughness: 0.5 },
};
const lampShade: MaterialOptions = { baseColor: 0x3a2508, emissive: { color: 0xffd89a, strength: 2 } };
const lampSize = 0.09;

interface Batch {
  readonly look: Material3D;
  readonly shadow: boolean;
  readonly indices: number[];
  mesh?: Mesh3D;
  drawn?: string;
}

export interface PieceMeshes {
  /** Everything drawn: the block's pieces, then a shade for each lamp. */
  readonly pieces: readonly BlockPiece[];
  /** Draws each piece whole, cut down or not at all, its cuts matching `pieces` by index. */
  show(cutaway: Cutaway): void;
}

/** A story's colours for its buildings, by building ID. */
export type Tints = Readonly<Record<string, { readonly wall: number; readonly floor: number }>>;

/** How a tint applies to each material; anything left out keeps its own colour. */
const tinted: Partial<Record<BlockMaterial, (tint: Tints[string]) => number>> = {
  wall: (tint) => tint.wall,
  facade: (tint) => tint.wall,
  floor: (tint) => tint.floor,
  roof: (tint) => (tint.wall >> 1) & 0x7f7f7f,
};

/**
 * Draws the block's pieces. Pieces of the same buildings and level that look alike share a mesh,
 * which is only rebuilt when the cutaway changes which of them show.
 */
export function createPieceMeshes(root: Container3D, model: BlockModel, tints: Tints = {}): PieceMeshes {
  const shades: BlockPiece[] = model.lamps.map(({ position: { x, y, z }, buildings, level }) => ({
    material: 'metal',
    buildings,
    level,
    box: { min: { x: x - lampSize, y: y - lampSize, z: z - lampSize }, max: { x: x + lampSize, y: y + lampSize, z: z + lampSize } },
  }));
  const pieces = [...model.pieces, ...shades];

  const materials = new Map<string, Material3D>();
  const materialFor = (name: BlockMaterial | 'lamp', building: string | undefined): Material3D => {
    const tint = building === undefined ? undefined : tints[building];
    const color = name !== 'lamp' && tint ? tinted[name]?.(tint) : undefined;
    const key = `${name}|${color ?? ''}`;
    let made = materials.get(key);
    if (!made) {
      made = new Material3D({
        roughness: 0.9,
        ...(name === 'lamp' ? lampShade : looks[name]),
        ...(color !== undefined && { baseColor: color }),
      });
      materials.set(key, made);
    }
    return made;
  };
  const batches = new Map<string, Batch>();
  pieces.forEach((piece, index) => {
    const name = index < model.pieces.length ? piece.material : 'lamp';
    const shadow = name !== 'lamp' && !name.includes('glass') && !isFlat(piece.box);
    const key = `${piece.buildings.join('+')}|${piece.level}|${name}|${shadow}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { look: materialFor(name, piece.buildings[0]), shadow, indices: [] };
      batches.set(key, batch);
    }
    batch.indices.push(index);
  });

  /** Fills a batch's mesh with the given boxes, making it on first use. */
  const redraw = (batch: Batch, boxes: Box[]): void => {
    const { mesh } = batch;
    if (boxes.length === 0) {
      if (mesh) mesh.visible = false;
      return;
    }
    const geometry = new Geometry3D(meshArrays(boxes));
    if (!mesh) {
      batch.mesh = root.addChild(new Mesh3D({ geometry, material: batch.look, castShadow: batch.shadow, receiveShadow: true }));
      return;
    }
    const old = mesh.geometry;
    mesh.geometry = geometry;
    old.destroy();
    mesh.visible = true;
  };

  return {
    pieces,
    show({ cuts, top }) {
      for (const batch of batches.values()) {
        const low = batch.indices.some((i) => cuts[i] === 'low');
        const drawn = batch.indices.map((i) => cuts[i][0]).join('') + (low ? top : '');
        if (drawn === batch.drawn) continue;
        batch.drawn = drawn;
        redraw(batch, batch.indices.flatMap((i) => shownBox(pieces[i].box, cuts[i], top) ?? []));
      }
    },
  };
}
