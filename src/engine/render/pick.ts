import type { NavGrid, NavPoint } from '../nav/path';
import type { BlockPiece, Box, Vec3 } from './blockModel';

export interface PickHit {
  readonly point: Vec3;
  /** Whether the ray came down onto a top surface, rather than into a side. */
  readonly top: boolean;
  /** The stair, ladder or hatch hit, if it was one. */
  readonly link?: number;
}

/** Where a ray enters a box, and whether through a horizontal face, or null when it misses. */
export function rayEntry(box: Box, origin: Vec3, direction: Vec3): { distance: number; top: boolean } | null {
  let near = -Infinity;
  let far = Infinity;
  let top = false;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (direction[axis] === 0) {
      if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return null;
      continue;
    }
    const a = (box.min[axis] - origin[axis]) / direction[axis];
    const b = (box.max[axis] - origin[axis]) / direction[axis];
    const first = Math.min(a, b);
    if (first > near) {
      near = first;
      top = axis === 'y';
    }
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far && near >= 0 ? { distance: near, top } : null;
}

/** The first piece of the block a ray hits. */
export function pickBlock(pieces: readonly BlockPiece[], origin: Vec3, direction: Vec3): PickHit | null {
  let best: { distance: number; top: boolean; link?: number } | null = null;
  for (const piece of pieces) {
    const hit = rayEntry(piece.box, origin, direction);
    if (hit && (!best || hit.distance < best.distance)) best = { ...hit, link: piece.link };
  }
  if (!best) return null;
  const { distance, top, link } = best;
  const point = {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  };
  return { point, top, link };
}

/**
 * Where to walk for a click that hit the block. A click on a stair, ladder or hatch takes it, to
 * the end away from `from`, the floor the walker is on. A click on a floor walks there. One on the
 * side of something walks to the floor at its foot, and one on a wall top to the nearest floor
 * beside it. A roof with nowhere to stand is ignored.
 */
export function walkTargetAt(grid: NavGrid, hit: PickHit, direction: Vec3, from?: number): NavPoint | null {
  const { cellSize, storeyHeight, floors, links } = grid.map;
  if (hit.link !== undefined && from !== undefined) {
    const [lower, upper] = [...links[hit.link]!.between].sort((a, b) => a.level - b.level);
    return grid.pointAt(from <= lower!.level ? upper! : lower!);
  }
  // Step back toward the viewer, so a hit on a face lands in the cell in front of it.
  const x = hit.point.x - direction.x * 0.05;
  const y = hit.point.y - direction.y * 0.05;
  const z = hit.point.z - direction.z * 0.05;
  const lowest = floors[0].level;
  let level = Math.floor((y + 0.1) / storeyHeight);

  for (;;) {
    const column = Math.floor(x / cellSize);
    const row = Math.floor(z / cellSize);
    if (grid.isOpen({ level, column, row })) return { level, x, z };

    let nearest: NavPoint | null = null;
    let distance = Infinity;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cell = { level, column: column + dc, row: row + dr };
        if (!grid.isOpen(cell)) continue;
        const point = grid.pointAt(cell);
        const away = (point.x - x) ** 2 + (point.z - z) ** 2;
        if (away < distance) {
          distance = away;
          nearest = point;
        }
      }
    }
    if (nearest) return nearest;
    if (hit.top || level <= lowest) return null;
    level -= 1;
  }
}
