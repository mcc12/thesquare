import type { DetectivePose, Direction } from '../sim/detective';
import type { BlockLadder, Vec3 } from './blockModel';

/** Where to draw a figure, and which way it faces. */
export interface FigurePlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians about the vertical; 0 faces south (+z) and π/2 east, as the figure model is built. */
  readonly yaw: number;
}

const lerp = (from: number, to: number, share: number): number => from + (to - from) * share;

export const yawOf = (facing: Direction): number => Math.atan2(facing.x, facing.z);

/** Turns the short way round from one angle to another. */
export function lerpAngle(from: number, to: number, share: number): number {
  const turn = 2 * Math.PI;
  let delta = (to - from) % turn;
  if (delta > Math.PI) delta -= turn;
  if (delta < -Math.PI) delta += turn;
  return from + delta * share;
}

/** The point a share of the way along a path, by length. */
function along(path: readonly Vec3[], share: number): Vec3 {
  const lengths = path.slice(1).map((point, i) => Math.hypot(point.x - path[i].x, point.y - path[i].y, point.z - path[i].z));
  let left = share * lengths.reduce((sum, length) => sum + length, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const part = lengths[i] > 0 ? Math.min(1, left / lengths[i]) : 1;
      const [from, to] = [path[i], path[i + 1]];
      return { x: lerp(from.x, to.x, part), y: lerp(from.y, to.y, part), z: lerp(from.z, to.z, part) };
    }
    left -= lengths[i];
  }
  return path[path.length - 1];
}

function distanceToLadder(ladder: BlockLadder, point: Vec3): number {
  const { lower, upper } = ladder;
  const d = { x: upper.x - lower.x, y: upper.y - lower.y, z: upper.z - lower.z };
  const lengthSquared = d.x * d.x + d.y * d.y + d.z * d.z;
  const share =
    lengthSquared > 0
      ? Math.min(1, Math.max(0, ((point.x - lower.x) * d.x + (point.y - lower.y) * d.y + (point.z - lower.z) * d.z) / lengthSquared))
      : 0;
  return Math.hypot(point.x - lower.x - d.x * share, point.y - lower.y - d.y * share, point.z - lower.z - d.z * share);
}

/**
 * Places a figure between its last two simulated poses (technical spec section 4). The simulation
 * climbs a ladder in a straight line between its ends; the figure goes up the wall's face and over
 * the top instead, facing the wall.
 */
export function figurePose(
  previous: DetectivePose,
  pose: DetectivePose,
  alpha: number,
  ladders: readonly BlockLadder[],
): FigurePlacement {
  const share = Math.min(1, Math.max(0, alpha));
  const point = { x: lerp(previous.x, pose.x, share), y: lerp(previous.y, pose.y, share), z: lerp(previous.z, pose.z, share) };
  const yaw = lerpAngle(yawOf(previous.facing), yawOf(pose.facing), share);
  if (pose.climbing !== 'ladder' && previous.climbing !== 'ladder') return { ...point, yaw };
  let closest: BlockLadder | undefined;
  for (const ladder of ladders) {
    if (!closest || distanceToLadder(ladder, point) < distanceToLadder(closest, point)) closest = ladder;
  }
  if (!closest) return { ...point, yaw };
  const { lower, upper, path } = closest;
  const climbed = upper.y !== lower.y ? (point.y - lower.y) / (upper.y - lower.y) : 0;
  if (climbed <= 0 || climbed >= 1) return { ...point, yaw };
  return { ...along(path, climbed), yaw: yawOf({ x: upper.x - lower.x, z: upper.z - lower.z }) };
}
