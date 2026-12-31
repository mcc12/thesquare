import { cellCenter, type BlockMap, type BuildingDefinition, type MapCell, type MapMarker } from '../nav/map';

/** What a piece of the block is made of. The scene gives each one a look. */
export type BlockMaterial =
  | 'ground'
  | 'pavement'
  | 'floor'
  | 'roof'
  | 'wall'
  | 'facade'
  | 'trim'
  | 'glass'
  | 'lit-glass'
  | 'stair'
  | 'metal';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Box {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface BlockPiece {
  readonly material: BlockMaterial;
  /** The buildings it belongs to, in map order, so it can be cut away with them. None for the street. */
  readonly buildings: readonly string[];
  /** The floor it belongs to: a wall's storey, or the level a roof is at. */
  readonly level: number;
  /** A box, or a surface facing up when `min.y` equals `max.y`. */
  readonly box: Box;
  /** For part of a stair, ladder or hatch, its index in the map's links, so tapping it takes it. */
  readonly link?: number;
}

/** A lamp over a door from the street into a building. */
export interface BlockLamp {
  readonly position: Vec3;
  readonly level: number;
  readonly buildings: readonly string[];
}

/** A ladder up a wall, and the way a figure climbs it: up the face, over the top and down to the far end. */
export interface BlockLadder {
  readonly lower: Vec3;
  readonly upper: Vec3;
  readonly path: readonly Vec3[];
}

export interface BlockModel {
  readonly pieces: readonly BlockPiece[];
  readonly lamps: readonly BlockLamp[];
  readonly ladders: readonly BlockLadder[];
  /** Unseen boxes that only catch taps, around things too thin to hit with a fingertip. */
  readonly tapTargets: readonly BlockPiece[];
  /** Everything but the ground around the map. */
  readonly bounds: Box;
}

/** Sizes in metres, chosen to read well from the follow camera rather than to match real buildings. */
export const blockSizes = {
  wall: 0.3,
  glass: 0.08,
  door: 2.3,
  lintel: 0.2,
  sill: 0.9,
  windowHead: 2.2,
  parapet: 0.8,
  fence: 2,
  /** A stair's width as a share of a cell. */
  stairWidth: 0.9,
  stepRise: 0.25,
  /** Room to stand under a floor above a stair; less than this and the floor is cut away. */
  headroom: 2,
  groundMargin: 40,
  /** Every surface sits this far above its floor's height, so it never meets the top of a wall below. */
  lift: 0.02,
  lampAboveDoor: 0.35,
  rungSpacing: 0.3,
} as const;

const eps = 1e-6;

interface Interval {
  readonly y0: number;
  readonly y1: number;
}

type BandKind = 'solid' | 'glass' | 'gap';

/** Part of a wall cell's height: solid, glass, or a gap for a doorway that still counts as wall for joining. */
interface Band extends Interval {
  readonly kind: BandKind;
  readonly material: BlockMaterial;
  readonly level: number;
  readonly buildings: readonly string[];
}

interface Surface {
  readonly material: BlockMaterial;
  readonly building?: string;
}

interface Footprint {
  /** Projected cells, with holes filled. */
  readonly inside: Uint8Array;
  /** Projected cells that are its walls. */
  readonly walls: Uint8Array;
}

const nothing: MapCell = { kind: 'nothing' };
const neighbours8: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
const quarters: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const isWallLike = (cell: MapCell): boolean => cell.kind === 'wall' || cell.kind === 'window' || cell.kind === 'door';
const isStructure = (cell: MapCell): boolean => isWallLike(cell) || cell.kind === 'solid';
const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({
  min: vec(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)),
  max: vec(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)),
});
const cellKey = (level: number, column: number, row: number): string => `${level},${column},${row}`;

class Block {
  readonly s: number;
  readonly h: number;
  readonly t: number;
  readonly columns: number;
  readonly rows: number;
  private readonly floors = new Map<number, readonly MapCell[]>();
  private readonly buildings = new Map<string, BuildingDefinition>();
  private readonly order = new Map<string, number>();
  /** The highest drawn level of each building with areas. */
  readonly top = new Map<string, number>();
  readonly footprints = new Map<string, Footprint>();
  private readonly ownerCache = new Map<string, readonly string[]>();

  constructor(readonly map: BlockMap) {
    this.s = map.cellSize;
    this.h = map.storeyHeight;
    this.t = Math.min(blockSizes.wall, 0.3 * map.cellSize);
    this.columns = map.columns;
    this.rows = map.rows;
    for (const floor of map.floors) this.floors.set(floor.level, floor.cells);
    map.buildings.forEach((building, index) => {
      this.buildings.set(building.id, building);
      this.order.set(building.id, index);
    });
    for (const area of map.areas.values()) {
      if (area.building === undefined) continue;
      this.top.set(area.building, Math.max(this.top.get(area.building) ?? -Infinity, area.level));
    }
    for (const building of this.top.keys()) this.footprints.set(building, this.footprint(building));
  }

  cell(level: number, column: number, row: number): MapCell {
    const cells = this.floors.get(level);
    if (!cells || column < 0 || row < 0 || column >= this.columns || row >= this.rows) return nothing;
    return cells[row * this.columns + column];
  }

  storeys(building: string): number {
    return this.buildings.get(building)?.storeys ?? 1;
  }

  areaBuilding(cell: MapCell): string | undefined {
    return cell.kind === 'floor' && cell.area !== undefined ? this.map.areas.get(cell.area)?.building : undefined;
  }

  sorted(ids: Iterable<string>): string[] {
    return [...new Set(ids)].sort((a, b) => (this.order.get(a) ?? 0) - (this.order.get(b) ?? 0));
  }

  /** The buildings a wall cell belongs to: those of the floors around it, and of closed buildings beside it. */
  owners(level: number, column: number, row: number): readonly string[] {
    const key = cellKey(level, column, row);
    let owners = this.ownerCache.get(key);
    if (!owners) {
      const found: string[] = [];
      for (const [dx, dz] of neighbours8) {
        const neighbour = this.cell(level, column + dx, row + dz);
        const building = this.areaBuilding(neighbour);
        if (building !== undefined) found.push(building);
        if (neighbour.kind === 'solid' && neighbour.building !== undefined && (dx === 0 || dz === 0)) {
          found.push(neighbour.building);
        }
      }
      owners = this.sorted(found);
      this.ownerCache.set(key, owners);
    }
    return owners;
  }

  /** The cells a building covers from street level up, with its walls and any holes inside. */
  private footprint(building: string): Footprint {
    const { columns, rows } = this;
    const lowest = Math.min(0, this.top.get(building) ?? 0);
    const inside = new Uint8Array(columns * rows);
    const walls = new Uint8Array(columns * rows);
    for (const area of this.map.areas.values()) {
      if (area.building !== building || area.level < lowest) continue;
      for (const { column, row } of area.cells) inside[row * columns + column] = 1;
    }
    for (const floor of this.map.floors) {
      if (floor.level < lowest) continue;
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          if (!isWallLike(floor.cells[row * columns + column])) continue;
          if (!this.owners(floor.level, column, row).includes(building)) continue;
          inside[row * columns + column] = 1;
          walls[row * columns + column] = 1;
        }
      }
    }
    fillHoles(inside, columns, rows);
    return { inside, walls };
  }

  onEdge(footprint: Footprint, column: number, row: number): boolean {
    return neighbours8.some(([dx, dz]) => !this.inside(footprint, column + dx, row + dz));
  }

  inside(footprint: Footprint, column: number, row: number): boolean {
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return false;
    return footprint.inside[row * this.columns + column] === 1;
  }
}

/** Marks every cell that can't be reached from the map's border without crossing the footprint. */
function fillHoles(inside: Uint8Array, columns: number, rows: number): void {
  const reached = new Uint8Array(columns * rows);
  const queue: number[] = [];
  const visit = (column: number, row: number): void => {
    if (column < 0 || row < 0 || column >= columns || row >= rows) return;
    const index = row * columns + column;
    if (inside[index] || reached[index]) return;
    reached[index] = 1;
    queue.push(index);
  };
  for (let column = 0; column < columns; column++) {
    visit(column, 0);
    visit(column, rows - 1);
  }
  for (let row = 0; row < rows; row++) {
    visit(0, row);
    visit(columns - 1, row);
  }
  while (queue.length > 0) {
    const index = queue.pop()!;
    const column = index % columns;
    const row = Math.floor(index / columns);
    visit(column + 1, row);
    visit(column - 1, row);
    visit(column, row + 1);
    visit(column, row - 1);
  }
  for (let index = 0; index < inside.length; index++) {
    if (!reached[index]) inside[index] = 1;
  }
}

/** The parts of a band not already covered. */
function subtract(band: Band, covered: readonly Interval[]): Band[] {
  let parts: Interval[] = [band];
  for (const cover of covered) {
    parts = parts.flatMap((part) => {
      if (cover.y1 <= part.y0 + eps || cover.y0 >= part.y1 - eps) return [part];
      const left = cover.y0 > part.y0 + eps ? [{ y0: part.y0, y1: cover.y0 }] : [];
      const right = cover.y1 < part.y1 - eps ? [{ y0: cover.y1, y1: part.y1 }] : [];
      return [...left, ...right];
    });
  }
  return parts.map(({ y0, y1 }) => ({ ...band, y0, y1 }));
}

/**
 * A scattered but fixed third of the windows are lit, three cells at a time, so a shopfront reads
 * as one lit room rather than stripes.
 */
const lit = (column: number, row: number, storey: number): boolean => {
  let mixed =
    Math.imul(Math.floor(column / 3), 0x27d4eb2d) ^ Math.imul(Math.floor(row / 3), 0x165667b1) ^ Math.imul(storey + 1, 0x9e3779b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  return ((mixed ^ (mixed >>> 13)) >>> 0) % 3 === 0;
};

/** One storey of a wall cell: plain wall, a window, or a doorway with a lintel. */
function storeyBands(
  block: Block,
  kind: 'wall' | 'window' | 'door',
  column: number,
  row: number,
  storey: number,
  buildings: readonly string[],
): Band[] {
  const { h } = block;
  const y = storey * h;
  const sill = Math.min(blockSizes.sill, 0.3 * h);
  const head = Math.min(blockSizes.windowHead, h - 0.3);
  const door = Math.min(blockSizes.door, h - 0.5);
  const lintel = door + Math.min(blockSizes.lintel, h - door);
  const band = (y0: number, y1: number, bandKind: BandKind, material: BlockMaterial): Band => ({
    y0: y + y0,
    y1: y + y1,
    kind: bandKind,
    material,
    level: storey,
    buildings,
  });
  if (kind === 'wall') return [band(0, h, 'solid', 'wall')];
  if (kind === 'window') {
    const glass = lit(column, row, storey) ? 'lit-glass' : 'glass';
    return [band(0, sill, 'solid', 'wall'), band(sill, head, 'glass', glass), band(head, h, 'solid', 'wall')];
  }
  return [band(0, door, 'gap', 'wall'), band(door, lintel, 'solid', 'trim'), band(lintel, h, 'solid', 'wall')];
}

/**
 * Everything drawn in one wall cell: a fence where no building owns it, a parapet on a roof, or its
 * storey. Where a building's top drawn floor stops short of its roof, its outer walls rise on with
 * windows over the ones drawn, then a parapet.
 */
function cellBands(block: Block, level: number, column: number, row: number, cell: MapCell): Band[] {
  const { h } = block;
  const owners = block.owners(level, column, row);
  const base = level * h;
  const blank = cell.kind === 'door' ? 'gap' : 'solid';
  if (owners.length === 0) {
    return [{ y0: base, y1: base + blockSizes.fence, kind: blank, material: 'wall', level, buildings: [] }];
  }
  if (level >= Math.max(...owners.map((owner) => block.storeys(owner)))) {
    return [{ y0: base, y1: base + blockSizes.parapet, kind: blank, material: 'wall', level, buildings: owners }];
  }
  const kind = cell.kind as 'wall' | 'window' | 'door';
  const bands = storeyBands(block, kind, column, row, level, owners);
  for (const owner of owners) {
    const footprint = block.footprints.get(owner);
    const storeys = block.storeys(owner);
    if (!footprint || block.top.get(owner) !== level || storeys <= level || !block.onEdge(footprint, column, row)) {
      continue;
    }
    for (let storey = level + 1; storey < storeys; storey++) {
      bands.push(...storeyBands(block, kind === 'wall' ? 'wall' : 'window', column, row, storey, [owner]));
    }
    const roof = storeys * h;
    bands.push({ y0: roof, y1: roof + blockSizes.parapet, kind: 'solid', material: 'wall', level: storeys, buildings: [owner] });
  }
  return bands;
}

interface Joins {
  readonly north: boolean;
  readonly east: boolean;
  readonly south: boolean;
  readonly west: boolean;
}

/**
 * A wall cell's boxes for part of its height. Walls run along cell centres: a slab east to west
 * reaching each joined neighbour, or a post, and arms north and south to joined neighbours.
 */
function wallBoxes(block: Block, column: number, row: number, y0: number, y1: number, kind: BandKind, joins: Joins): Box[] {
  const { s, t } = block;
  const x0 = column * s;
  const z0 = row * s;
  const cx = x0 + s / 2;
  const cz = z0 + s / 2;
  const west = joins.west ? x0 : cx - t / 2;
  const east = joins.east ? x0 + s : cx + t / 2;
  if (kind === 'solid') {
    const boxes = [box(west, y0, cz - t / 2, east, y1, cz + t / 2)];
    if (joins.north) boxes.push(box(cx - t / 2, y0, z0, cx + t / 2, y1, cz - t / 2));
    if (joins.south) boxes.push(box(cx - t / 2, y0, cz + t / 2, cx + t / 2, y1, z0 + s));
    return boxes;
  }
  const g = blockSizes.glass / 2;
  const boxes: Box[] = [];
  const northSouth = joins.north || joins.south;
  if (joins.east || joins.west || !northSouth) boxes.push(box(west, y0, cz - g, east, y1, cz + g));
  if (northSouth) {
    boxes.push(box(cx - g, y0, joins.north ? z0 : cz - t / 2, cx + g, y1, joins.south ? z0 + s : cz + t / 2));
  }
  return boxes;
}

/** Walls, windows, doors, fences and parapets, with fillers up to closed buildings beside them. */
function walls(block: Block, suppressed: ReadonlySet<string>): BlockPiece[] {
  const { columns, rows, h, s, t } = block;
  const bandsAt = new Map<number, Band[]>();
  const place = (index: number, band: Band): void => {
    const list = bandsAt.get(index) ?? [];
    list.push(...subtract(band, list));
    bandsAt.set(index, list);
  };
  const wallCells: { level: number; column: number; row: number; cell: MapCell }[] = [];
  for (const floor of block.map.floors) {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const cell = floor.cells[row * columns + column];
        if (isWallLike(cell) && !suppressed.has(cellKey(floor.level, column, row))) {
          wallCells.push({ level: floor.level, column, row, cell });
        }
      }
    }
  }
  for (const { level, column, row, cell } of wallCells) {
    for (const band of cellBands(block, level, column, row, cell)) place(row * columns + column, band);
  }

  // Walls beside a closed building rise with it, and a filler closes the gap to its side.
  const pieces: BlockPiece[] = [];
  for (const { level, column, row, cell } of wallCells) {
    for (const [dx, dz] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      const neighbour = block.cell(level, column + dx, row + dz);
      if (neighbour.kind !== 'solid' || neighbour.building === undefined) continue;
      const building = neighbour.building;
      const top = block.storeys(building) * h;
      const buildings = [building];
      place(row * columns + column, { y0: level * h, y1: top, kind: 'solid', material: 'facade', level, buildings });
      if (cell.kind !== 'wall') continue;
      const cx = (column + 0.5) * s;
      const cz = (row + 0.5) * s;
      const filler =
        dx !== 0
          ? box(cx + (dx * t) / 2, level * h, row * s, cx + (dx * s) / 2, top, (row + 1) * s)
          : box(column * s, level * h, cz + (dz * t) / 2, (column + 1) * s, top, cz + (dz * s) / 2);
      pieces.push({ material: 'facade', buildings, level, box: filler });
    }
  }

  const solidCover = new Map<number, Interval[]>();
  for (const floor of block.map.floors) {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const cell = floor.cells[row * columns + column];
        if (cell.kind !== 'solid' || cell.building === undefined) continue;
        const below = block.cell(floor.level - 1, column, row);
        if (below.kind === 'solid' && below.building === cell.building) continue;
        const list = solidCover.get(row * columns + column) ?? [];
        list.push({ y0: floor.level * h, y1: block.storeys(cell.building) * h });
        solidCover.set(row * columns + column, list);
      }
    }
  }
  const coverAt = (column: number, row: number): readonly Interval[] => {
    if (column < 0 || row < 0 || column >= columns || row >= rows) return [];
    const index = row * columns + column;
    return [...(bandsAt.get(index) ?? []), ...(solidCover.get(index) ?? [])];
  };
  const covers = (intervals: readonly Interval[], y: number): boolean =>
    intervals.some(({ y0, y1 }) => y0 - eps <= y && y <= y1 + eps);

  for (const [index, bands] of bandsAt) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const north = coverAt(column, row - 1);
    const east = coverAt(column + 1, row);
    const south = coverAt(column, row + 1);
    const west = coverAt(column - 1, row);
    const ends = [north, east, south, west].flatMap((side) => side.flatMap(({ y0, y1 }) => [y0, y1]));
    for (const band of bands) {
      if (band.kind === 'gap') continue;
      const cuts = [band.y0, band.y1, ...ends.filter((y) => y > band.y0 + eps && y < band.y1 - eps)].sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [y0, y1] = [cuts[i], cuts[i + 1]];
        if (y1 - y0 < eps) continue;
        const mid = (y0 + y1) / 2;
        const joins = { north: covers(north, mid), east: covers(east, mid), south: covers(south, mid), west: covers(west, mid) };
        for (const part of wallBoxes(block, column, row, y0, y1, band.kind, joins)) {
          pieces.push({ material: band.material, buildings: band.buildings, level: band.level, box: part });
        }
      }
    }
  }
  return pieces;
}

/** Splits a grid into rectangles of cells with the same key, greedily, row by row. */
function rectangles(
  width: number,
  height: number,
  keyAt: (i: number, j: number) => string | undefined,
): { i0: number; j0: number; i1: number; j1: number; key: string }[] {
  const used = new Uint8Array(width * height);
  const found: { i0: number; j0: number; i1: number; j1: number; key: string }[] = [];
  const free = (i: number, j: number, key: string): boolean => !used[j * width + i] && keyAt(i, j) === key;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const key = keyAt(i, j);
      if (key === undefined || used[j * width + i]) continue;
      let i1 = i + 1;
      while (i1 < width && free(i1, j, key)) i1++;
      let j1 = j + 1;
      while (j1 < height) {
        let row = true;
        for (let ii = i; ii < i1 && row; ii++) row = free(ii, j1, key);
        if (!row) break;
        j1++;
      }
      for (let jj = j; jj < j1; jj++) used.fill(1, jj * width + i, jj * width + i1);
      found.push({ i0: i, j0: j, i1, j1, key });
    }
  }
  return found;
}

function floorSurface(block: Block, level: number, cell: MapCell): Surface | undefined {
  if (cell.kind !== 'floor') return undefined;
  const building = block.areaBuilding(cell);
  if (building === undefined) return { material: 'pavement' };
  return { material: level >= block.storeys(building) ? 'roof' : 'floor', building };
}

/**
 * The floor under a quarter of a cell. Floor cells are floored throughout; a wall cell's quarter
 * takes the floor beside it, looking across the wall first, so floors meet under the wall's centre.
 */
function floorQuarter(block: Block, level: number, column: number, row: number, dx: number, dz: number): Surface | undefined {
  const cell = block.cell(level, column, row);
  if (cell.kind === 'floor') return floorSurface(block, level, cell);
  if (!isWallLike(cell)) return undefined;
  for (const [c, r] of [
    [column, row + dz],
    [column + dx, row],
    [column + dx, row + dz],
  ]) {
    const neighbour = block.cell(level, c, r);
    if (!isStructure(neighbour)) return floorSurface(block, level, neighbour);
  }
  for (const [ndx, ndz] of neighbours8) {
    const surface = floorSurface(block, level, block.cell(level, column + ndx, row + ndz));
    if (surface) return surface;
  }
  return undefined;
}

const quarterIndex = (block: Block, column: number, row: number, dx: number, dz: number): number =>
  (row * 2 + (dz > 0 ? 1 : 0)) * block.columns * 2 + column * 2 + (dx > 0 ? 1 : 0);

function surfacePieces(
  block: Block,
  keyAt: (qi: number, qj: number) => string | undefined,
  y: number,
  level: number,
  surface: (key: string) => { material: BlockMaterial; buildings: readonly string[] },
): BlockPiece[] {
  const half = block.s / 2;
  return rectangles(block.columns * 2, block.rows * 2, keyAt).map(({ i0, j0, i1, j1, key }) => ({
    ...surface(key),
    level,
    box: box(i0 * half, y, j0 * half, i1 * half, y, j1 * half),
  }));
}

/** Every floor, cut where stairs and hatches pass up through it. */
function floors(block: Block, cut: ReadonlyMap<number, ReadonlySet<number>>): BlockPiece[] {
  const pieces: BlockPiece[] = [];
  for (const floor of block.map.floors) {
    const { level } = floor;
    const holes = cut.get(level);
    const surfaces = new Map<string, Surface>();
    const keys: (string | undefined)[] = new Array(block.columns * 2 * block.rows * 2);
    for (let row = 0; row < block.rows; row++) {
      for (let column = 0; column < block.columns; column++) {
        for (const [dx, dz] of quarters) {
          const index = quarterIndex(block, column, row, dx, dz);
          if (holes?.has(index)) continue;
          const surface = floorQuarter(block, level, column, row, dx, dz);
          if (!surface) continue;
          const key = `${surface.material}|${surface.building ?? ''}`;
          surfaces.set(key, surface);
          keys[index] = key;
        }
      }
    }
    const width = block.columns * 2;
    pieces.push(
      ...surfacePieces(block, (i, j) => keys[j * width + i], level * block.h + blockSizes.lift, level, (key) => {
        const surface = surfaces.get(key)!;
        return { material: surface.material, buildings: surface.building === undefined ? [] : [surface.building] };
      }),
    );
  }
  return pieces;
}

/** Whether a quarter of a cell is under a building's roof, which ends along the middle of its outer walls. */
function roofQuarter(block: Block, footprint: Footprint, column: number, row: number, dx: number, dz: number): boolean {
  const inside = (c: number, r: number): boolean => block.inside(footprint, c, r);
  const wall = (c: number, r: number): boolean => inside(c, r) && footprint.walls[r * block.columns + c] === 1;
  if (!inside(column, row)) return false;
  if (!wall(column, row)) return true;
  for (const [c, r] of [
    [column, row + dz],
    [column + dx, row],
    [column + dx, row + dz],
  ]) {
    if (!wall(c, r)) return inside(c, r);
  }
  return neighbours8.some(([ndx, ndz]) => inside(column + ndx, row + ndz) && !wall(column + ndx, row + ndz));
}

/** Roofs over buildings whose drawn floors stop below their roof. */
function roofs(block: Block): BlockPiece[] {
  const pieces: BlockPiece[] = [];
  for (const [building, footprint] of block.footprints) {
    const storeys = block.storeys(building);
    if ((block.top.get(building) ?? 0) >= storeys) continue;
    const width = block.columns * 2;
    const roofed = new Uint8Array(width * block.rows * 2);
    for (let row = 0; row < block.rows; row++) {
      for (let column = 0; column < block.columns; column++) {
        for (const [dx, dz] of quarters) {
          if (roofQuarter(block, footprint, column, row, dx, dz)) roofed[quarterIndex(block, column, row, dx, dz)] = 1;
        }
      }
    }
    const keyAt = (i: number, j: number): string | undefined => (roofed[j * width + i] ? 'roof' : undefined);
    const buildings = [building];
    pieces.push(...surfacePieces(block, keyAt, storeys * block.h + blockSizes.lift, storeys, () => ({ material: 'roof', buildings })));
  }
  return pieces;
}

/** Closed buildings, drawn solid from their lowest floor to their roof. */
function solids(block: Block): BlockPiece[] {
  const pieces: BlockPiece[] = [];
  const { s, h } = block;
  for (const floor of block.map.floors) {
    const keyAt = (column: number, row: number): string | undefined => {
      const cell = floor.cells[row * block.columns + column];
      if (cell.kind !== 'solid' || cell.building === undefined) return undefined;
      const below = block.cell(floor.level - 1, column, row);
      return below.kind === 'solid' && below.building === cell.building ? undefined : cell.building;
    };
    for (const { i0, j0, i1, j1, key } of rectangles(block.columns, block.rows, keyAt)) {
      const top = block.storeys(key) * h;
      pieces.push({ material: 'facade', buildings: [key], level: floor.level, box: box(i0 * s, floor.level * h, j0 * s, i1 * s, top, j1 * s) });
    }
  }
  return pieces;
}

function ground(block: Block): BlockPiece[] {
  const width = block.columns * block.s;
  const depth = block.rows * block.s;
  const m = blockSizes.groundMargin;
  return [
    box(-m, 0, -m, width + m, 0, 0),
    box(-m, 0, depth, width + m, 0, depth + m),
    box(-m, 0, 0, 0, 0, depth),
    box(width, 0, 0, width + m, 0, depth),
  ].map((part) => ({ material: 'ground', buildings: [], level: 0, box: part }));
}

interface LinkEnds {
  readonly lower: MapMarker;
  readonly upper: MapMarker;
  readonly a: Vec3;
  readonly b: Vec3;
  readonly buildings: readonly string[];
}

function linkEnds(block: Block, between: readonly [MapMarker, MapMarker]): LinkEnds {
  const [first, second] = between;
  const [lower, upper] = first.level <= second.level ? [first, second] : [second, first];
  const buildings = block.sorted(
    [lower, upper].flatMap((end) => {
      const building = block.map.areas.get(end.area)?.building;
      return building === undefined ? [] : [building];
    }),
  );
  return { lower, upper, a: cellCenter(block.map, lower), b: cellCenter(block.map, upper), buildings };
}

interface Openings {
  readonly pieces: BlockPiece[];
  readonly ladders: BlockLadder[];
  readonly tapTargets: BlockPiece[];
  /** Wall cells a stair runs through on its lower floor, by `level,column,row`. */
  readonly suppressed: Set<string>;
  /** Quarters cut from floors above stairs and hatches, by level. */
  readonly cut: Map<number, Set<number>>;
}

/** Stairs and hatches as flights of solid steps, and ladders as rails and rungs up a wall. */
function links(block: Block): Openings {
  const { s } = block;
  const result: Openings = { pieces: [], ladders: [], tapTargets: [], suppressed: new Set(), cut: new Map() };
  for (const [index, link] of block.map.links.entries()) {
    const ends = linkEnds(block, link.between);
    if (link.kind === 'ladder') {
      result.ladders.push(ladder(block, ends, index, result));
      continue;
    }
    const { lower, upper, a, b, buildings } = ends;
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    let run = Math.hypot(dx, dz);
    let start = { x: a.x, z: a.z };
    const stacked = run < eps;
    if (stacked) {
      [dx, dz, run] = [0, s, s];
      start = { x: a.x, z: a.z - s / 2 };
    }
    const dir = { x: dx / run, z: dz / run };
    const rise = b.y - a.y;
    const steps = Math.max(2, Math.round(rise / blockSizes.stepRise));
    const halfWidth = (blockSizes.stairWidth * s) / 2;
    const alongX = Math.abs(dir.x) >= Math.abs(dir.z);
    for (let i = 0; i < steps; i++) {
      const p0 = { x: start.x + (dir.x * i * run) / steps, z: start.z + (dir.z * i * run) / steps };
      const p1 = { x: start.x + (dir.x * (i + 1) * run) / steps, z: start.z + (dir.z * (i + 1) * run) / steps };
      const mid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
      const top = a.y + ((i + 0.5) / steps) * rise;
      const step = alongX
        ? box(p0.x, a.y, mid.z - halfWidth, p1.x, top, mid.z + halfWidth)
        : box(mid.x - halfWidth, a.y, p0.z, mid.x + halfWidth, top, p1.z);
      result.pieces.push({ material: 'stair', buildings, level: lower.level, box: step, link: index });
    }

    // Walls the flight runs through on its lower floor give way to it.
    for (let k = 0; k <= 64; k++) {
      const column = Math.floor((start.x + (dir.x * k * run) / 64) / s);
      const row = Math.floor((start.z + (dir.z * k * run) / 64) / s);
      const atEnd = [lower, upper].some((end) => end.column === column && end.row === row);
      if (!atEnd && isWallLike(block.cell(lower.level, column, row))) result.suppressed.add(cellKey(lower.level, column, row));
    }

    // The floor above opens wherever there isn't room to stand on the flight.
    const holes = result.cut.get(upper.level) ?? new Set<number>();
    result.cut.set(upper.level, holes);
    const reach = Math.ceil(run / s) + 1;
    for (let row = upper.row - reach; row <= upper.row + reach; row++) {
      for (let column = upper.column - reach; column <= upper.column + reach; column++) {
        if (column < 0 || row < 0 || column >= block.columns || row >= block.rows) continue;
        for (const [qx, qz] of quarters) {
          const q = { x: (column + 0.5 + qx / 4) * s, z: (row + 0.5 + qz / 4) * s };
          let open: boolean;
          if (stacked) {
            open = column === upper.column && row === upper.row;
          } else {
            const along = ((q.x - start.x) * dir.x + (q.z - start.z) * dir.z) / run;
            const across = Math.abs((q.x - start.x) * dir.z - (q.z - start.z) * dir.x);
            open = along >= 0 && along <= 1 && across < s / 2 && a.y + along * rise > b.y - blockSizes.headroom;
          }
          if (open) holes.add(quarterIndex(block, column, row, qx, qz));
        }
      }
    }
    if (link.kind === 'hatch') {
      result.pieces.push(...hatchFrame(block, holes, upper, ends).map((piece) => ({ ...piece, link: index })));
    }
  }
  return result;
}

/** A thin metal frame around a hatch's opening in the floor above. */
function hatchFrame(block: Block, holes: ReadonlySet<number>, upper: MapMarker, ends: LinkEnds): BlockPiece[] {
  const width = block.columns * 2;
  const half = block.s / 2;
  let [i0, j0, i1, j1] = [Infinity, Infinity, -Infinity, -Infinity];
  const reach = 4 + Math.ceil(Math.hypot(ends.b.x - ends.a.x, ends.b.z - ends.a.z) / half);
  for (const index of holes) {
    const i = index % width;
    const j = Math.floor(index / width);
    if (Math.abs(i - upper.column * 2) > reach || Math.abs(j - upper.row * 2) > reach) continue;
    [i0, j0, i1, j1] = [Math.min(i0, i), Math.min(j0, j), Math.max(i1, i + 1), Math.max(j1, j + 1)];
  }
  if (!Number.isFinite(i0)) return [];
  const [x0, z0, x1, z1] = [i0 * half, j0 * half, i1 * half, j1 * half];
  const y = upper.level * block.h + blockSizes.lift;
  const f = 0.06;
  return [
    box(x0 - f, y, z0 - f, x1 + f, y + f, z0),
    box(x0 - f, y, z1, x1 + f, y + f, z1 + f),
    box(x0 - f, y, z0, x0, y + f, z1),
    box(x1, y, z0, x1 + f, y + f, z1),
  ].map((part) => ({ material: 'metal', buildings: ends.buildings, level: upper.level, box: part }));
}

/** Rails and rungs on the lower side of the wall between a ladder's ends, and the path up it. */
function ladder(block: Block, ends: LinkEnds, link: number, result: Openings): BlockLadder {
  const { s, h, t } = block;
  const { a, b, lower, buildings } = ends;
  const run = Math.hypot(b.x - a.x, b.z - a.z);
  const d = run < eps ? { x: 0, z: -1 } : { x: (b.x - a.x) / run, z: (b.z - a.z) / run };
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const wallColumn = Math.floor(mid.x / s);
  const wallRow = Math.floor(mid.z / s);
  let top = b.y;
  for (const level of [lower.level, ends.upper.level]) {
    const cell = block.cell(level, wallColumn, wallRow);
    if (!isWallLike(cell)) continue;
    const owners = block.owners(level, wallColumn, wallRow);
    const tallest = owners.length === 0 ? 0 : Math.max(...owners.map((owner) => block.storeys(owner)));
    const height = owners.length === 0 ? blockSizes.fence : level >= tallest ? blockSizes.parapet : h;
    top = Math.max(top, level * h + height);
  }
  const plane = { x: mid.x - d.x * (t / 2 + 0.06), z: mid.z - d.z * (t / 2 + 0.06) };
  const across = Math.abs(d.x) >= Math.abs(d.z) ? 'z' : 'x';
  const rail = 0.025;
  const spread = 0.25;
  const railTop = top + 0.3;
  const part = (offset: number, y0: number, y1: number, size: number, length: number): Box =>
    across === 'x'
      ? box(plane.x + offset - length, y0, plane.z - size, plane.x + offset + length, y1, plane.z + size)
      : box(plane.x - size, y0, plane.z + offset - length, plane.x + size, y1, plane.z + offset + length);
  const parts = [part(-spread, a.y, railTop, rail, rail), part(spread, a.y, railTop, rail, rail)];
  for (let y = a.y + blockSizes.rungSpacing; y < railTop - 0.1; y += blockSizes.rungSpacing) {
    parts.push(part(0, y - 0.02, y + 0.02, 0.02, spread));
  }
  for (const piece of parts) result.pieces.push({ material: 'metal', buildings, level: lower.level, box: piece, link });
  result.tapTargets.push({ material: 'metal', buildings, level: lower.level, box: part(0, a.y, railTop + 0.3, 0.2, 0.5), link });

  const foot = { x: mid.x - d.x * (t / 2 + 0.3), z: mid.z - d.z * (t / 2 + 0.3) };
  const over = { x: mid.x + d.x * (t / 2 + 0.3), z: mid.z + d.z * (t / 2 + 0.3) };
  return {
    lower: a,
    upper: b,
    path: [a, vec(foot.x, a.y, foot.z), vec(foot.x, top, foot.z), vec(over.x, top, over.z), b],
  };
}

/** Lamps over doors that lead in from the street, on the street side. */
function lamps(block: Block): BlockLamp[] {
  const found: BlockLamp[] = [];
  const { s, h, t } = block;
  const door = Math.min(blockSizes.door, h - 0.5);
  for (const floor of block.map.floors) {
    for (let row = 0; row < block.rows; row++) {
      for (let column = 0; column < block.columns; column++) {
        if (floor.cells[row * block.columns + column].kind !== 'door') continue;
        for (const [dx, dz] of [
          [0, 1],
          [1, 0],
        ] as const) {
          const one = block.cell(floor.level, column - dx, row - dz);
          const other = block.cell(floor.level, column + dx, row + dz);
          if (one.kind !== 'floor' || other.kind !== 'floor') continue;
          const [behind, ahead] = [block.areaBuilding(one), block.areaBuilding(other)];
          const building = behind ?? ahead;
          if (building === undefined || (behind !== undefined && ahead !== undefined)) continue;
          const offset = (ahead === undefined ? 1 : -1) * (t / 2 + 0.15);
          const position = vec(
            (column + 0.5) * s + dx * offset,
            floor.level * h + door + blockSizes.lampAboveDoor,
            (row + 0.5) * s + dz * offset,
          );
          found.push({ position, level: floor.level, buildings: [building] });
        }
      }
    }
  }
  return found;
}

/** Merges boxes with the same look that touch end to end, one axis at a time. */
function mergeBoxes(pieces: readonly BlockPiece[]): BlockPiece[] {
  let merged = [...pieces];
  for (const axis of ['y', 'x', 'z'] as const) {
    const others = (['x', 'y', 'z'] as const).filter((other) => other !== axis);
    const groups = new Map<string, BlockPiece[]>();
    for (const piece of merged) {
      const key = [
        piece.material,
        piece.level,
        piece.buildings.join(','),
        piece.link ?? '',
        ...others.flatMap((other) => [piece.box.min[other].toFixed(4), piece.box.max[other].toFixed(4)]),
      ].join('|');
      const group = groups.get(key) ?? [];
      group.push(piece);
      groups.set(key, group);
    }
    merged = [];
    for (const group of groups.values()) {
      group.sort((p, q) => p.box.min[axis] - q.box.min[axis]);
      let current = group[0];
      for (const piece of group.slice(1)) {
        if (piece.box.min[axis] <= current.box.max[axis] + eps) {
          const max = { ...current.box.max, [axis]: Math.max(current.box.max[axis], piece.box.max[axis]) };
          current = { ...current, box: { min: current.box.min, max } };
        } else {
          merged.push(current);
          current = piece;
        }
      }
      merged.push(current);
    }
  }
  return merged;
}

export const isFlat = (part: Box): boolean => part.max.y - part.min.y < eps;

/**
 * The block in grey-box, from its map (technical spec section 10): floors, walls with windows and
 * doors, roofs, closed buildings, stairs, ladders, and lamps over the doors in from the street.
 * Pieces are tagged with their buildings and level so the scene can cut them away.
 */
export function buildBlockModel(map: BlockMap): BlockModel {
  const block = new Block(map);
  const openings = links(block);
  const boxes = mergeBoxes([...walls(block, openings.suppressed), ...solids(block), ...openings.pieces]);
  const pieces = [...boxes, ...floors(block, openings.cut), ...roofs(block), ...ground(block)];
  const lampList = lamps(block);
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const point of [
    ...pieces.filter((piece) => piece.material !== 'ground').flatMap((piece) => [piece.box.min, piece.box.max]),
    ...lampList.map((lamp) => lamp.position),
  ]) {
    for (const axis of ['x', 'y', 'z'] as const) {
      min[axis] = Math.min(min[axis], point[axis]);
      max[axis] = Math.max(max[axis], point[axis]);
    }
  }
  return { pieces, lamps: lampList, ladders: openings.ladders, tapTargets: openings.tapTargets, bounds: { min, max } };
}

export interface MeshArrays {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint32Array;
}

/**
 * Triangles for boxes, with flat normals and faces wound counter-clockwise seen from outside. A flat
 * box is drawn as its top face only.
 */
export function meshArrays(boxes: readonly Box[]): MeshArrays {
  const faces = boxes.reduce((count, part) => count + (isFlat(part) ? 1 : 6), 0);
  const positions = new Float32Array(faces * 12);
  const normals = new Float32Array(faces * 12);
  const indices = new Uint32Array(faces * 6);
  let face = 0;
  const quad = (normal: Vec3, corners: Vec3[]): void => {
    const [a, b, c] = corners;
    const cross = vec(
      (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
      (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
      (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
    );
    if (cross.x * normal.x + cross.y * normal.y + cross.z * normal.z < 0) corners.reverse();
    corners.forEach((corner, k) => {
      positions.set([corner.x, corner.y, corner.z], face * 12 + k * 3);
      normals.set([normal.x, normal.y, normal.z], face * 12 + k * 3);
    });
    const first = face * 4;
    indices.set([first, first + 1, first + 2, first, first + 2, first + 3], face * 6);
    face++;
  };
  for (const { min, max } of boxes) {
    if (isFlat({ min, max })) {
      quad(vec(0, 1, 0), [vec(min.x, max.y, min.z), vec(min.x, max.y, max.z), vec(max.x, max.y, max.z), vec(max.x, max.y, min.z)]);
      continue;
    }
    for (const sign of [-1, 1]) {
      const x = sign > 0 ? max.x : min.x;
      const y = sign > 0 ? max.y : min.y;
      const z = sign > 0 ? max.z : min.z;
      quad(vec(sign, 0, 0), [vec(x, min.y, min.z), vec(x, max.y, min.z), vec(x, max.y, max.z), vec(x, min.y, max.z)]);
      quad(vec(0, sign, 0), [vec(min.x, y, min.z), vec(min.x, y, max.z), vec(max.x, y, max.z), vec(max.x, y, min.z)]);
      quad(vec(0, 0, sign), [vec(min.x, min.y, z), vec(max.x, min.y, z), vec(max.x, max.y, z), vec(min.x, max.y, z)]);
    }
  }
  return { positions, normals, indices };
}
