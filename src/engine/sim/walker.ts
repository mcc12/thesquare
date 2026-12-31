import { cellAt, type Facing, type LinkKind } from '../nav/map';
import type { NavGrid, NavPoint } from '../nav/path';
import { cellKey } from '../nav/reach';

/** A direction on the ground: x is east and z is south. */
export interface Direction {
  readonly x: number;
  readonly z: number;
}

/** Where someone is and which way they face, for drawing. */
export interface WalkerPose {
  /** The floor they stand on, or the one they are leaving while on a link. */
  readonly level: number;
  /** Metres east, up and south of the map's north-west corner at ground level. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: Direction;
  /** The kind of link they are on, or null when on a floor. */
  readonly climbing: LinkKind | null;
}

export interface WalkerOptions {
  readonly grid: NavGrid;
  /** Where they start, which must be in an area. */
  readonly at: NavPoint;
  readonly facing?: Direction;
  /** Called when they walk into another area. */
  readonly onEnter?: (area: string, from: string) => void;
}

type Plan =
  | { readonly kind: 'idle' }
  | { readonly kind: 'route'; readonly waypoints: NavPoint[] }
  | { readonly kind: 'walk'; readonly direction: Direction };

interface Climb {
  readonly kind: LinkKind;
  readonly from: { readonly x: number; readonly y: number; readonly z: number };
  readonly to: NavPoint;
  readonly length: number;
  travelled: number;
}

/** A stair's foot or head, and the way to walk into it to take it. */
interface StairEnd {
  readonly kind: LinkKind;
  readonly other: NavPoint;
  readonly along: Direction;
}

export const facingDirections: Record<Facing, Direction> = {
  north: { x: 0, z: -1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: 1 },
  west: { x: -1, z: 0 },
};

const idle: Plan = { kind: 'idle' };
/** How close to a cell's edge a blocked step stops, in metres. */
const edgeGap = 1e-3;
/** Walking into a stair end within 60 degrees of the stair's direction takes it. */
const stairCone = 0.5;

/** The same direction with length 1, or undefined when there is none. */
export function unit(x: number, z: number): Direction | undefined {
  const length = Math.sqrt(x * x + z * z);
  return length > 0 && Number.isFinite(length) ? { x: x / length, z: z / length } : undefined;
}

/** Stairs by the cell at each end, worked out once per grid. */
const stairsOf = new WeakMap<NavGrid, Map<string, StairEnd[]>>();

function stairEnds(grid: NavGrid): Map<string, StairEnd[]> {
  let stairs = stairsOf.get(grid);
  if (stairs) return stairs;
  stairs = new Map();
  for (const { kind, between } of grid.map.links) {
    if (kind !== 'stair') continue;
    for (const [end, other] of [between, [between[1], between[0]]]) {
      const along = unit(other.column - end.column, other.row - end.row);
      if (along) {
        const key = cellKey(end);
        stairs.set(key, [...(stairs.get(key) ?? []), { kind, other: grid.pointAt(other), along }]);
      }
    }
  }
  stairsOf.set(grid, stairs);
  return stairs;
}

/**
 * A body walking the map, for the detective and NPCs alike (technical spec section 9): along a
 * route, or in a direction, sliding along walls without cutting corners. Walking into a stair takes
 * it; ladders and hatches are only taken by routes. `place` is the area they are in, unchanged in
 * doorways and on links. Only arithmetic and square roots are used, so every browser agrees.
 */
export class Walker {
  readonly grid: NavGrid;
  private point: NavPoint;
  private height: number;
  private heading: Direction;
  private plan: Plan = idle;
  private climb: Climb | null = null;
  private here: string;
  private last: WalkerPose;
  private readonly onEnter?: (area: string, from: string) => void;

  constructor(options: WalkerOptions) {
    const { grid, at, facing = facingDirections.south, onEnter } = options;
    const area = cellAt(grid.map, grid.cellOf(at)).area;
    if (area === undefined) {
      throw new Error(`Cannot start walking outside every area, at ${cellKey(grid.cellOf(at))}`);
    }
    this.grid = grid;
    this.point = at;
    this.height = at.level * grid.map.storeyHeight;
    this.heading = facing;
    this.here = area;
    this.onEnter = onEnter;
    this.last = this.pose;
  }

  get pose(): WalkerPose {
    return {
      level: this.point.level,
      x: this.point.x,
      y: this.height,
      z: this.point.z,
      facing: this.heading,
      climbing: this.climb?.kind ?? null,
    };
  }

  /** The pose at the start of the last tick, for smoothing between ticks. */
  get previous(): WalkerPose {
    return this.last;
  }

  /** Whether they moved during the last tick. */
  get moving(): boolean {
    const now = this.pose;
    return now.x !== this.last.x || now.y !== this.last.y || now.z !== this.last.z || now.level !== this.last.level;
  }

  /** The area they are in, or were last in while in a doorway or on a link. */
  get place(): string {
    return this.here;
  }

  /** The spot they stand on. On a link, the point they are leaving. */
  get position(): NavPoint {
    return this.point;
  }

  /** Whether they still have somewhere to walk, or are on a link. */
  get walking(): boolean {
    return this.climb !== null || this.plan.kind !== 'idle';
  }

  /** The corners still to walk through on the current route, ending at its target. */
  get route(): readonly NavPoint[] {
    return this.plan.kind === 'route' ? [...this.plan.waypoints] : [];
  }

  /** Records where they are at the start of a tick, before anything moves them. */
  begin(): void {
    this.last = this.pose;
  }

  /** Plans a route to a spot, from the end of the link if on one. Returns false if there is no way there. */
  routeTo(target: NavPoint): boolean {
    const from = this.climb ? this.climb.to : this.point;
    const route = this.grid.route(from, target);
    if (!route) return false;
    this.plan = route.length > 1 ? { kind: 'route', waypoints: route.slice(1) } : idle;
    return true;
  }

  /** Keeps walking this way until told otherwise. No length means stop. */
  walkIn(direction: Direction): void {
    const along = unit(direction.x, direction.z);
    this.plan = along ? { kind: 'walk', direction: along } : idle;
  }

  /** Turns to face a spot. */
  face(point: NavPoint): void {
    this.heading = unit(point.x - this.point.x, point.z - this.point.z) ?? this.heading;
  }

  /** Stops walking. Anyone on a link finishes it. */
  stop(): void {
    this.plan = idle;
  }

  /** Walks up to `distance` metres. Returns the distance left over once there is nowhere to go. */
  advance(distance: number): number {
    let budget = distance;
    while (budget > 0) {
      if (this.climb) {
        budget = this.climbFor(budget);
      } else if (this.plan.kind === 'route') {
        budget = this.follow(this.plan.waypoints, budget);
      } else if (this.plan.kind === 'walk') {
        const stair = this.stairAhead(this.plan.direction);
        if (stair) {
          this.startClimb(stair.kind, stair.other);
        } else {
          this.walk(this.plan.direction, budget);
          budget = 0;
        }
      } else {
        break;
      }
    }
    this.notice();
    return budget;
  }

  /** Walks along a route, taking links where it changes floor. Returns the distance left over. */
  private follow(waypoints: NavPoint[], budget: number): number {
    const next = waypoints[0];
    if (next.level !== this.point.level) {
      waypoints.shift();
      this.startClimb(this.linkKind(this.point, next), next);
    } else {
      const dx = next.x - this.point.x;
      const dz = next.z - this.point.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      this.heading = unit(dx, dz) ?? this.heading;
      if (distance > budget) {
        this.point = { level: next.level, x: this.point.x + (dx * budget) / distance, z: this.point.z + (dz * budget) / distance };
        return 0;
      }
      this.point = next;
      waypoints.shift();
      budget -= distance;
    }
    if (waypoints.length === 0) {
      this.plan = idle;
    }
    return budget;
  }

  /** Walks in a direction, one axis at a time, so walls stop one part of the step and not the other. */
  private walk(direction: Direction, distance: number): void {
    this.heading = direction;
    const parts = Math.ceil(distance / (this.grid.map.cellSize / 2));
    for (let part = 0; part < parts; part++) {
      this.slide('x', (direction.x * distance) / parts);
      this.slide('z', (direction.z * distance) / parts);
    }
  }

  private slide(axis: 'x' | 'z', delta: number): void {
    if (delta === 0) return;
    const moved = { ...this.point, [axis]: this.point[axis] + delta };
    if (this.grid.isOpen(this.grid.cellOf(moved))) {
      this.point = moved;
      return;
    }
    const size = this.grid.map.cellSize;
    const cell = Math.floor(this.point[axis] / size);
    const edge = delta > 0 ? Math.max(this.point[axis], (cell + 1) * size - edgeGap) : Math.min(this.point[axis], cell * size + edgeGap);
    this.point = { ...this.point, [axis]: edge };
  }

  /** The stair that walking this way from here would take, if any. */
  private stairAhead(direction: Direction): StairEnd | undefined {
    return stairEnds(this.grid)
      .get(cellKey(this.grid.cellOf(this.point)))
      ?.find((end) => end.along.x * direction.x + end.along.z * direction.z > stairCone);
  }

  private startClimb(kind: LinkKind, to: NavPoint): void {
    const { storeyHeight } = this.grid.map;
    const dx = to.x - this.point.x;
    const dy = to.level * storeyHeight - this.height;
    const dz = to.z - this.point.z;
    this.heading = unit(dx, dz) ?? this.heading;
    this.climb = {
      kind,
      from: { x: this.point.x, y: this.height, z: this.point.z },
      to,
      length: Math.sqrt(dx * dx + dy * dy + dz * dz),
      travelled: 0,
    };
  }

  /** Moves along the link being taken. Returns the distance left over once off it. */
  private climbFor(budget: number): number {
    const climb = this.climb!;
    const left = climb.length - climb.travelled;
    if (left <= budget) {
      this.point = climb.to;
      this.height = climb.to.level * this.grid.map.storeyHeight;
      this.climb = null;
      this.notice();
      return budget - left;
    }
    climb.travelled += budget;
    const share = climb.travelled / climb.length;
    const { from, to } = climb;
    const toY = to.level * this.grid.map.storeyHeight;
    this.point = { level: this.point.level, x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
    this.height = from.y + (toY - from.y) * share;
    return 0;
  }

  /** The kind of the link joining the cells of two points, which a route only steps between along one. */
  private linkKind(from: NavPoint, to: NavPoint): LinkKind {
    const a = cellKey(this.grid.cellOf(from));
    const b = cellKey(this.grid.cellOf(to));
    const link = this.grid.map.links.find(({ between: [one, two] }) => {
      const ends = [cellKey(one), cellKey(two)];
      return ends.includes(a) && ends.includes(b);
    });
    return link?.kind ?? 'stair';
  }

  /** Updates `place` when they have walked into another area. */
  private notice(): void {
    if (this.climb) return;
    const area = cellAt(this.grid.map, this.grid.cellOf(this.point)).area;
    if (area !== undefined && area !== this.here) {
      const from = this.here;
      this.here = area;
      this.onEnter?.(area, from);
    }
  }
}
