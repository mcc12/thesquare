import type { BlockPiece, Box, Vec3 } from './blockModel';
import { rayEntry } from './pick';

export type Cut = 'solid' | 'low' | 'hidden';

export interface Cutaway {
  /** One for each piece. */
  readonly cuts: readonly Cut[];
  /** The height that low pieces are cut down to. */
  readonly top: number;
}

export interface Sightline {
  /** The detective's feet. */
  readonly detective: Vec3;
  readonly camera: Vec3;
  /** The building they are in, if any. */
  readonly building: string | undefined;
}

/** Heights on the detective, and how far either side of them, that the camera must be able to see. */
const heights = [0.2, 1.2, 1.7];
const halfWidth = 0.8;
/** The floor around the detective that should stay in view: how far toward the camera, and to each side. */
const depths = [2, 5, 8];
const sides = [-5, 0, 5];
/** How high a cut-down wall stands above the detective's floor. */
const stubHeight = 0.6;
/** Walls this far toward the camera from the detective are cut down. */
const nearSide = 0.5;

/** The points the camera should be able to see: the detective, and the floor around them. */
function targets({ x, y, z }: Vec3, toCamera: { x: number; z: number }): Vec3[] {
  const at = (depth: number, side: number, height: number): Vec3 => ({
    x: x + toCamera.x * depth - toCamera.z * side,
    y: y + height,
    z: z + toCamera.z * depth + toCamera.x * side,
  });
  return [
    ...heights.map((height) => at(0, 0, height)),
    at(0, halfWidth, 1.2),
    at(0, -halfWidth, 1.2),
    ...depths.flatMap((depth) => sides.map((side) => at(depth, side, stubHeight))),
  ];
}

/**
 * Which pieces to hide or cut down to a low stub so the detective stays in view (technical spec
 * section 9). The roof and floors above them in their building are hidden, and its walls on the
 * camera side are cut down, as is any other building or loose piece in the way.
 */
export function cutaway(pieces: readonly BlockPiece[], sight: Sightline, storeyHeight: number): Cutaway {
  const { detective, camera, building } = sight;
  const level = Math.floor((detective.y + 0.1) / storeyHeight);
  const top = level * storeyHeight + stubHeight;
  const length = Math.hypot(camera.x - detective.x, camera.z - detective.z) || 1;
  const toCamera = { x: (camera.x - detective.x) / length, z: (camera.z - detective.z) / length };
  const directions = targets(detective, toCamera).map((t) => ({ x: t.x - camera.x, y: t.y - camera.y, z: t.z - camera.z }));

  const own = (piece: BlockPiece): boolean => building !== undefined && piece.buildings.includes(building);
  const inTheWay = (piece: BlockPiece): boolean =>
    piece.box.max.y > top &&
    directions.some((direction) => {
      const hit = rayEntry(piece.box, camera, direction);
      return hit !== null && hit.distance < 1;
    });

  const blocking = new Set<string>();
  const loose = new Set<BlockPiece>();
  for (const piece of pieces) {
    if (own(piece) || !inTheWay(piece)) continue;
    if (piece.buildings.length === 0) loose.add(piece);
    else for (const id of piece.buildings) blocking.add(id);
  }

  const nearCamera = ({ box }: BlockPiece): boolean => {
    const x = (box.min.x + box.max.x) / 2 - detective.x;
    const z = (box.min.z + box.max.z) / 2 - detective.z;
    return x * toCamera.x + z * toCamera.z > nearSide;
  };
  const cutDown = ({ box }: BlockPiece): Cut => (box.max.y <= top ? 'solid' : box.min.y >= top ? 'hidden' : 'low');

  const cuts = pieces.map((piece) => {
    if (own(piece)) {
      if (piece.level > level) return 'hidden';
      // Stairs stay whole, so the detective never climbs thin air.
      return piece.level === level && piece.material !== 'stair' && nearCamera(piece) ? cutDown(piece) : 'solid';
    }
    return loose.has(piece) || piece.buildings.some((id) => blocking.has(id)) ? cutDown(piece) : 'solid';
  });
  return { cuts, top };
}

/** The part of each piece that shows, leaving out those that don't. */
export function shownPieces(pieces: readonly BlockPiece[], { cuts, top }: Cutaway): BlockPiece[] {
  return pieces.flatMap((piece, i) => {
    const box = shownBox(piece.box, cuts[i], top);
    return box ? [{ ...piece, box }] : [];
  });
}

export function shownBox(box: Box, cut: Cut, top: number): Box | null {
  if (cut === 'hidden') return null;
  return cut === 'low' ? { min: box.min, max: { ...box.max, y: top } } : box;
}
