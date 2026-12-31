import { isWalkable, type BlockMap, type CellPosition } from './map';

/** A spot on a floor, in metres from the map's north-west corner. */
export interface NavPoint {
  readonly level: number;
  readonly x: number;
  readonly z: number;
}

/** Steps to the 8 cells around one: columns, rows, cost in cells. Diagonals never cut a corner. */
const steps = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

interface LinkStep {
  readonly to: number;
  readonly cost: number;
}

/**
 * The nodes still to visit, cheapest estimate first. Ties go to the node nearer the goal, then to
 * the one found first, so equal routes always come out the same.
 */
class OpenSet {
  private readonly nodes: number[] = [];
  private readonly totals: number[] = [];
  private readonly remaining: number[] = [];
  private readonly order: number[] = [];
  private added = 0;

  get size(): number {
    return this.nodes.length;
  }

  push(node: number, total: number, remaining: number): void {
    let index = this.nodes.length;
    this.nodes.push(node);
    this.totals.push(total);
    this.remaining.push(remaining);
    this.order.push(this.added++);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!this.before(index, parent)) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  pop(): number {
    const top = this.nodes[0];
    const last = this.nodes.length - 1;
    this.swap(0, last);
    this.nodes.pop();
    this.totals.pop();
    this.remaining.pop();
    this.order.pop();
    let index = 0;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let first = index;
      if (left < this.nodes.length && this.before(left, first)) first = left;
      if (right < this.nodes.length && this.before(right, first)) first = right;
      if (first === index) return top;
      this.swap(index, first);
      index = first;
    }
  }

  private before(a: number, b: number): boolean {
    if (this.totals[a] !== this.totals[b]) return this.totals[a] < this.totals[b];
    if (this.remaining[a] !== this.remaining[b]) return this.remaining[a] < this.remaining[b];
    return this.order[a] < this.order[b];
  }

  private swap(a: number, b: number): void {
    for (const list of [this.nodes, this.totals, this.remaining, this.order]) {
      [list[a], list[b]] = [list[b], list[a]];
    }
  }
}

/**
 * The walkable cells of a map as a graph for finding routes (technical spec section 9). Walking
 * moves between cells that share a side or a corner, never cutting past a wall; links (stairs,
 * ladders and hatches) join floors. Routes are found with A*, then smoothed so they run straight
 * wherever there is a clear line.
 */
export class NavGrid {
  private readonly levels: readonly number[];
  private readonly perFloor: number;
  private readonly walkable: Uint8Array;
  private readonly opaque: Uint8Array;
  private readonly links = new Map<number, LinkStep[]>();
  /** Which private building each cell is in, counting from 1, or 0 for none. */
  private readonly premises: Uint16Array;
  /** Storey height measured in cells, for distances between floors. */
  private readonly storey: number;

  constructor(readonly map: BlockMap) {
    this.levels = map.floors.map((floor) => floor.level);
    this.perFloor = map.columns * map.rows;
    this.storey = map.storeyHeight / map.cellSize;
    this.walkable = new Uint8Array(this.levels.length * this.perFloor);
    this.opaque = new Uint8Array(this.walkable.length);
    map.floors.forEach((floor, index) => {
      floor.cells.forEach((cell, at) => {
        this.walkable[index * this.perFloor + at] = isWalkable(cell) ? 1 : 0;
        this.opaque[index * this.perFloor + at] = cell.kind === 'wall' || cell.kind === 'solid' ? 1 : 0;
      });
    });
    this.premises = new Uint16Array(this.walkable.length);
    map.buildings
      .filter((building) => building.private)
      .forEach((building, index) => {
        for (const area of building.areas ?? []) {
          for (const cell of map.areas.get(area)!.cells) {
            this.premises[this.node(cell)!] = index + 1;
          }
        }
      });
    for (const { between } of map.links) {
      const [a, b] = between.map((end) => this.node(end)!);
      const cost = this.distance(a, b);
      this.links.set(a, [...(this.links.get(a) ?? []), { to: b, cost }]);
      this.links.set(b, [...(this.links.get(b) ?? []), { to: a, cost }]);
    }
  }

  /** Whether a cell can be walked on. Outside the map, or on a floor not drawn, it can't. */
  isOpen(position: CellPosition): boolean {
    const node = this.node(position);
    return node !== undefined && this.walkable[node] === 1;
  }

  /** The cell a point is in. */
  cellOf(point: NavPoint): CellPosition {
    return {
      level: point.level,
      column: Math.floor(point.x / this.map.cellSize),
      row: Math.floor(point.z / this.map.cellSize),
    };
  }

  /** The middle of a cell. */
  pointAt(cell: CellPosition): NavPoint {
    return {
      level: cell.level,
      x: (cell.column + 0.5) * this.map.cellSize,
      z: (cell.row + 0.5) * this.map.cellSize,
    };
  }

  /** A marker's cell, or the walkable cell nearest the middle of an area. */
  spot(id: string): NavPoint | undefined {
    const marker = this.map.markers.get(id);
    if (marker) return this.pointAt(marker);
    const cells = this.map.areas.get(id)?.cells.filter((cell) => this.isOpen(cell));
    if (!cells?.length) return undefined;
    const column = cells.reduce((sum, cell) => sum + cell.column, 0) / cells.length;
    const row = cells.reduce((sum, cell) => sum + cell.row, 0) / cells.length;
    const distance = (cell: CellPosition) => (cell.column - column) ** 2 + (cell.row - row) ** 2;
    return this.pointAt(cells.reduce((best, cell) => (distance(cell) < distance(best) ? cell : best)));
  }

  /**
   * The cheapest chain of cells from one cell to another, both included, or undefined when either
   * can't be walked on or there is no way between them. It only goes inside a private building
   * that one of the two cells is in, or opens on to.
   */
  findCells(from: CellPosition, to: CellPosition): CellPosition[] | undefined {
    const start = this.node(from);
    const goal = this.node(to);
    if (start === undefined || goal === undefined || !this.walkable[start] || !this.walkable[goal]) {
      return undefined;
    }
    const passable = this.passable(start, goal);
    const cost = new Float64Array(this.walkable.length).fill(Infinity);
    const parent = new Int32Array(this.walkable.length).fill(-1);
    const done = new Uint8Array(this.walkable.length);
    const open = new OpenSet();
    cost[start] = 0;
    open.push(start, this.distance(start, goal), this.distance(start, goal));

    while (open.size > 0) {
      const current = open.pop();
      if (done[current]) continue;
      done[current] = 1;
      if (current === goal) {
        const cells: CellPosition[] = [];
        for (let node = goal; node !== -1; node = parent[node]) {
          cells.push(this.position(node));
        }
        return cells.reverse();
      }
      const visit = (next: number, step: number): void => {
        if (done[next] || !passable(next)) return;
        const reached = cost[current] + step;
        if (reached < cost[next]) {
          cost[next] = reached;
          parent[next] = current;
          const remaining = this.distance(next, goal);
          open.push(next, reached + remaining, remaining);
        }
      };
      const floorStart = current - (current % this.perFloor);
      const column = current % this.map.columns;
      const row = Math.floor((current % this.perFloor) / this.map.columns);
      for (const [dc, dr, step] of steps) {
        const c = column + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= this.map.columns || r >= this.map.rows) continue;
        if (dc !== 0 && dr !== 0) {
          const across = floorStart + row * this.map.columns + c;
          const along = floorStart + r * this.map.columns + column;
          if (!passable(across) || !passable(along)) continue;
        }
        visit(floorStart + r * this.map.columns + c, step);
      }
      for (const link of this.links.get(current) ?? []) {
        visit(link.to, link.cost);
      }
    }
    return undefined;
  }

  /**
   * Whether a straight line between two points on one floor stays on walkable cells. Passing
   * exactly through a corner needs both cells beside it to be walkable.
   */
  lineOfSight(a: NavPoint, b: NavPoint): boolean {
    return this.clearLine(a, b, (node) => this.walkable[node] === 1);
  }

  /**
   * Whether someone at one point could see the other: both on one floor, with no wall or closed
   * building between. Windows and doorways can be seen through.
   */
  canSee(a: NavPoint, b: NavPoint): boolean {
    return this.clearLine(a, b, (node) => this.opaque[node] === 0);
  }

  /** Whether a straight line between two points on one floor only crosses passable cells. */
  private clearLine(a: NavPoint, b: NavPoint, passable: (node: number) => boolean): boolean {
    if (a.level !== b.level) return false;
    const size = this.map.cellSize;
    const level = a.level;
    const x0 = a.x / size;
    const z0 = a.z / size;
    const x1 = b.x / size;
    const z1 = b.z / size;
    let column = Math.floor(x0);
    let row = Math.floor(z0);
    const endColumn = Math.floor(x1);
    const endRow = Math.floor(z1);
    const open = (c: number, r: number): boolean => {
      const node = this.node({ level, column: c, row: r });
      return node !== undefined && passable(node);
    };
    if (!open(column, row)) return false;

    const dx = x1 - x0;
    const dz = z1 - z0;
    const stepColumn = Math.sign(dx);
    const stepRow = Math.sign(dz);
    const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const deltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let nextX = dx > 0 ? (column + 1 - x0) / dx : dx < 0 ? (x0 - column) / -dx : Infinity;
    let nextZ = dz > 0 ? (row + 1 - z0) / dz : dz < 0 ? (z0 - row) / -dz : Infinity;
    let limit = Math.abs(endColumn - column) + Math.abs(endRow - row);

    while ((column !== endColumn || row !== endRow) && limit-- > 0) {
      if (nextX < nextZ) {
        column += stepColumn;
        nextX += deltaX;
      } else if (nextZ < nextX) {
        row += stepRow;
        nextZ += deltaZ;
      } else {
        if (!open(column + stepColumn, row) || !open(column, row + stepRow)) return false;
        column += stepColumn;
        row += stepRow;
        nextX += deltaX;
        nextZ += deltaZ;
      }
      if (!open(column, row)) return false;
    }
    return column === endColumn && row === endRow;
  }

  /**
   * A route between two points as the corners to walk through, starting with `from` and ending
   * with `to`. Where consecutive points are on different floors, the walk between them is a link.
   * Undefined when there is no way there.
   */
  route(from: NavPoint, to: NavPoint): NavPoint[] | undefined {
    const cells = this.findCells(this.cellOf(from), this.cellOf(to));
    if (!cells) return undefined;
    const points = [from, ...cells.slice(1, -1).map((cell) => this.pointAt(cell)), to];
    const passable = this.passable(this.node(cells[0])!, this.node(cells[cells.length - 1])!);

    const route: NavPoint[] = [];
    let runStart = 0;
    for (let index = 1; index <= points.length; index++) {
      if (index === points.length || points[index].level !== points[index - 1].level) {
        route.push(...this.straighten(points.slice(runStart, index), passable));
        runStart = index;
      }
    }
    return route.filter(
      (point, index) =>
        index === 0 ||
        point.level !== route[index - 1].level ||
        point.x !== route[index - 1].x ||
        point.z !== route[index - 1].z,
    );
  }

  /** Drops the points of a run on one floor that a straight line can skip. */
  private straighten(run: readonly NavPoint[], passable: (node: number) => boolean): NavPoint[] {
    if (run.length <= 2) return [...run];
    const kept = [run[0]];
    let anchor = 0;
    for (let index = anchor + 2; index < run.length; index++) {
      if (!this.clearLine(run[anchor], run[index], passable)) {
        anchor = index - 1;
        kept.push(run[anchor]);
      }
    }
    kept.push(run[run.length - 1]);
    return kept;
  }

  /** Which cells a route between two nodes may use: any but private buildings at neither end. */
  private passable(start: number, goal: number): (node: number) => boolean {
    const inside = new Set([...this.premisesAt(start), ...this.premisesAt(goal)]);
    return (node) => this.walkable[node] === 1 && (this.premises[node] === 0 || inside.has(this.premises[node]));
  }

  /** The private buildings a cell is in, or, for a doorway, opens on to. */
  private premisesAt(node: number): number[] {
    const { level, column, row } = this.position(node);
    const floor = this.map.floors[this.levels.indexOf(level)];
    if (floor.cells[node % this.perFloor].kind !== 'door') return [this.premises[node]];
    return steps.map(([dc, dr]) => {
      const next = this.node({ level, column: column + dc, row: row + dr });
      return next === undefined ? 0 : this.premises[next];
    });
  }

  private node(position: CellPosition): number | undefined {
    const floor = this.levels.indexOf(position.level);
    const { column, row } = position;
    if (floor < 0 || column < 0 || row < 0 || column >= this.map.columns || row >= this.map.rows) {
      return undefined;
    }
    return floor * this.perFloor + row * this.map.columns + column;
  }

  private position(node: number): CellPosition {
    const at = node % this.perFloor;
    return {
      level: this.levels[(node - at) / this.perFloor],
      column: at % this.map.columns,
      row: Math.floor(at / this.map.columns),
    };
  }

  /** Straight-line distance in cells, counting floors by storey height. Never more than a route. */
  private distance(a: number, b: number): number {
    const { columns } = this.map;
    const atA = a % this.perFloor;
    const atB = b % this.perFloor;
    const dc = (atA % columns) - (atB % columns);
    const dr = Math.floor(atA / columns) - Math.floor(atB / columns);
    const dl = (this.levels[(a - atA) / this.perFloor] - this.levels[(b - atB) / this.perFloor]) * this.storey;
    return Math.sqrt(dc * dc + dr * dr + dl * dl);
  }
}
