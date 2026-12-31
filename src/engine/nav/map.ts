import {
  createValidator,
  expectBoolean,
  expectFields,
  expectList,
  expectNumber,
  expectObject,
  expectObjects,
  expectOneOf,
  expectText,
  isFields,
  RuleRegistry,
  type Fields,
  type Validator,
} from '../events/rules';

/** A compass direction. North is up the page, as maps are drawn. */
export type Facing = 'north' | 'east' | 'south' | 'west';
export const facings: readonly Facing[] = ['north', 'east', 'south', 'west'];

/** How a link between floors looks. All are walked the same way. */
export type LinkKind = 'stair' | 'ladder' | 'hatch';
const linkKinds: readonly LinkKind[] = ['stair', 'ladder', 'hatch'];

/** Characters with the same meaning on every map. The legend names the rest. */
export const mapSymbols = { nothing: ' ', wall: '#', window: '=', door: '+' } as const;
const symbols: ReadonlySet<string> = new Set(Object.values(mapSymbols));

/** A legend character: floor in an area, one named cell of an area, or part of a closed building. */
export type LegendEntry =
  | {
      readonly area: string;
      /** Names this cell, for the start, links and spots NPCs use. Its character is drawn once. */
      readonly marker?: string;
    }
  | {
      /** A building with no way in, drawn solid up to its roof. */
      readonly building: string;
    };

export interface FloorDefinition {
  /** 0 is street level, -1 a cellar, 1 the floor above the street. */
  readonly level: number;
  /** One string per row, north at the top. Every row of every floor is the same width. */
  readonly rows: readonly string[];
}

export interface LinkDefinition {
  readonly id: string;
  readonly kind: LinkKind;
  /** Markers at either end, on floors next to each other. */
  readonly between: readonly [string, string];
}

export interface BuildingDefinition {
  readonly id: string;
  /** Storeys above the street, which set the height of its walls. Its roof is at level `storeys`. */
  readonly storeys: number;
  /** Areas inside it, below it or on its roof. A closed building has none and is drawn solid. */
  readonly areas?: readonly string[];
  /** Nobody cuts through it: routes only go inside to start or end there. */
  readonly private?: boolean;
  /** Its insides can be seen from outside, so the people in it are drawn. */
  readonly glazed?: boolean;
}

/**
 * A city block drawn as text, one grid per floor (technical spec section 9). Cells are square;
 * walls, windows and doors take whole cells. Areas off street level must be in a building.
 */
export interface MapDefinition {
  /** Metres along each side of a cell. */
  readonly cellSize: number;
  /** Metres from one floor to the next. */
  readonly storeyHeight: number;
  /** What each character means, besides `mapSymbols`. */
  readonly legend: Readonly<Record<string, LegendEntry>>;
  readonly floors: readonly FloorDefinition[];
  readonly links?: readonly LinkDefinition[];
  readonly buildings?: readonly BuildingDefinition[];
  /** Where the detective starts each loop. */
  readonly start: { readonly marker: string; readonly facing: Facing };
}

export type CellKind = 'nothing' | 'wall' | 'window' | 'door' | 'floor' | 'solid';

export interface MapCell {
  readonly kind: CellKind;
  /** The area a floor cell is in. */
  readonly area?: string;
  readonly marker?: string;
  /** The closed building a solid cell is part of. */
  readonly building?: string;
}

/** A cell's place on the map: its floor, then column (west to east) and row (north to south). */
export interface CellPosition {
  readonly level: number;
  readonly column: number;
  readonly row: number;
}

export interface MapFloor {
  readonly level: number;
  /** Cells row by row, at `row * columns + column`. */
  readonly cells: readonly MapCell[];
}

export interface MapArea {
  readonly id: string;
  readonly level: number;
  readonly building?: string;
  readonly cells: readonly CellPosition[];
}

export interface MapMarker extends CellPosition {
  readonly id: string;
  readonly area: string;
}

export interface MapLink {
  readonly id: string;
  readonly kind: LinkKind;
  readonly between: readonly [MapMarker, MapMarker];
}

/** A validated map, ready for navigation and drawing. */
export interface BlockMap {
  readonly cellSize: number;
  readonly storeyHeight: number;
  readonly columns: number;
  readonly rows: number;
  /** From the lowest floor up. */
  readonly floors: readonly MapFloor[];
  readonly areas: ReadonlyMap<string, MapArea>;
  readonly markers: ReadonlyMap<string, MapMarker>;
  readonly links: readonly MapLink[];
  readonly buildings: readonly BuildingDefinition[];
  readonly start: { readonly marker: MapMarker; readonly facing: Facing };
}

const nothing: MapCell = { kind: 'nothing' };
const symbolCells: ReadonlyMap<string, MapCell> = new Map([
  [mapSymbols.nothing, nothing],
  [mapSymbols.wall, { kind: 'wall' }],
  [mapSymbols.window, { kind: 'window' }],
  [mapSymbols.door, { kind: 'door' }],
]);

/** Splits a row into characters, so any character, including emoji, takes one cell. */
const characters = (row: string): string[] => [...row];

/** The cell at a position; outside the map, or on a floor not drawn, there is nothing. */
export function cellAt(map: BlockMap, position: CellPosition): MapCell {
  const { level, column, row } = position;
  const floor = map.floors.find((candidate) => candidate.level === level);
  if (!floor || column < 0 || row < 0 || column >= map.columns || row >= map.rows) {
    return nothing;
  }
  return floor.cells[row * map.columns + column];
}

export const isWalkable = (cell: MapCell): boolean => cell.kind === 'floor' || cell.kind === 'door';

/** The middle of a cell at floor height, in metres from the map's north-west corner. */
export function cellCenter(map: BlockMap, position: CellPosition): { x: number; y: number; z: number } {
  return {
    x: (position.column + 0.5) * map.cellSize,
    y: position.level * map.storeyHeight,
    z: (position.row + 0.5) * map.cellSize,
  };
}

/** The area IDs a map's legend names, read leniently so a level can be checked against a broken map. */
export function legendAreas(map: Fields): Set<string> {
  return legendNames(map, 'area');
}

/** The marker IDs a map's legend names, read as leniently. */
export function legendMarkers(map: Fields): Set<string> {
  return legendNames(map, 'marker');
}

function legendNames(map: Fields, field: 'area' | 'marker'): Set<string> {
  const legend = isFields(map.legend) ? map.legend : {};
  return new Set(
    Object.values(legend).flatMap((entry) => (isFields(entry) && typeof entry[field] === 'string' ? [entry[field]] : [])),
  );
}

interface CheckedFloor {
  readonly index: number;
  readonly level: number;
  readonly grid: readonly (readonly string[])[];
}

/** Checks the legend, returning its valid entries. */
function checkLegend(map: Fields, check: Validator): Map<string, LegendEntry> {
  const entries = new Map<string, LegendEntry>();
  const legend = expectObject(map, check, 'legend');
  const areaCharacter = new Map<string, string>();
  const markerCharacter = new Map<string, string>();
  for (const [character, entry] of Object.entries(legend ?? {})) {
    const nested = check.at('legend');
    if (characters(character).length !== 1) {
      nested.error(character, 'must be one character');
      continue;
    }
    if (symbols.has(character)) {
      nested.error(character, 'is a fixed symbol: " " is nothing, "#" a wall, "=" a window and "+" a door');
      continue;
    }
    if (!isFields(entry)) {
      nested.error(character, 'must be an object');
      continue;
    }
    const inner = nested.at(character);
    expectFields(entry, inner, ['area', 'marker', 'building']);
    if (entry.building !== undefined) {
      expectText(entry, inner, 'building');
      if (entry.area !== undefined || entry.marker !== undefined) {
        inner.error('building', 'marks solid cells, so it cannot have an area or marker');
      } else if (typeof entry.building === 'string' && entry.building !== '') {
        entries.set(character, { building: entry.building });
      }
      continue;
    }
    expectText(entry, inner, 'area');
    expectText(entry, inner, 'marker', { optional: true });
    if (typeof entry.area !== 'string' || entry.area === '') continue;
    if (typeof entry.marker === 'string' && entry.marker !== '') {
      const other = markerCharacter.get(entry.marker);
      if (other !== undefined) {
        inner.error('marker', `"${entry.marker}" is also "${other}"`);
      }
      markerCharacter.set(entry.marker, character);
    } else if (entry.marker === undefined) {
      const other = areaCharacter.get(entry.area);
      if (other !== undefined) {
        inner.error('area', `"${entry.area}" is already drawn with "${other}"`);
      }
      areaCharacter.set(entry.area, character);
    }
    entries.set(character, { area: entry.area, ...(typeof entry.marker === 'string' ? { marker: entry.marker } : {}) });
  }
  const areas = new Set([...entries.values()].flatMap((entry) => ('area' in entry ? [entry.area] : [])));
  for (const [marker, character] of markerCharacter) {
    if (areas.has(marker)) {
      check.at('legend').at(character).error('marker', `"${marker}" is also an area`);
    }
  }
  return entries;
}

/** Checks the floors are whole, distinct levels with grids of one size, returning them. */
function checkFloors(map: Fields, check: Validator): CheckedFloor[] {
  const floors: CheckedFloor[] = [];
  const levels = new Set<number>();
  let size: { columns: number; rows: number; floor: number; where: string } | undefined;
  expectObjects(map, check, 'floors', (floor, nested, index) => {
    expectFields(floor, nested, ['level', 'rows']);
    expectNumber(floor, nested, 'level', { whole: true });
    const level = floor.level;
    if (typeof level === 'number' && Number.isInteger(level)) {
      if (levels.has(level)) {
        nested.error('level', `${level} is listed twice`);
      }
      levels.add(level);
    }
    const rows = expectList(floor, nested, 'rows');
    if (Array.isArray(floor.rows) && rows.length === 0) {
      nested.error('rows', 'needs at least one row');
    }
    const grid: string[][] = [];
    rows.forEach((row, rowIndex) => {
      if (typeof row !== 'string') {
        nested.at('rows').error(`[${rowIndex}]`, 'must be text');
        return;
      }
      const cells = characters(row);
      size ??= { columns: cells.length, rows: rows.length, floor: index, where: `floors[${index}].rows[${rowIndex}]` };
      if (cells.length !== size.columns) {
        nested.at('rows').error(`[${rowIndex}]`, `is ${cells.length} cells wide; every row must be ${size.columns}, like ${size.where}`);
      }
      grid.push(cells);
    });
    if (size && rows.length > 0 && rows.length !== size.rows) {
      nested.error('rows', `has ${rows.length} rows; every floor must have ${size.rows}, like floors[${size.floor}]`);
    }
    if (typeof level === 'number' && Number.isInteger(level) && grid.length === rows.length && rows.length > 0) {
      floors.push({ index, level, grid });
    }
  });
  if (Array.isArray(map.floors) && map.floors.length > 0 && !levels.has(0)) {
    check.error('floors', 'needs a street-level floor (level 0)');
  }
  return floors;
}

interface Drawn {
  /** Cells of each area. */
  readonly areas: Map<string, CellPosition[]>;
  /** Cells of each marker character. */
  readonly markers: Map<string, CellPosition[]>;
  /** Solid cells of each closed building. */
  readonly solids: Map<string, CellPosition[]>;
}

function addTo<K, V>(lists: Map<K, V[]>, key: K, value: V): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/** Reads every cell, reporting characters the legend lacks and doors that lead nowhere. */
function readFloors(floors: readonly CheckedFloor[], legend: ReadonlyMap<string, LegendEntry>, check: Validator): Drawn {
  const drawn: Drawn = { areas: new Map(), markers: new Map(), solids: new Map() };
  for (const { index, level, grid } of floors) {
    const rows = check.at(`floors[${index}]`).at('rows');
    const walkable = (column: number, row: number): boolean => {
      const character = grid[row]?.[column];
      const entry = character === undefined ? undefined : legend.get(character);
      return character === mapSymbols.door || (entry !== undefined && 'area' in entry);
    };
    grid.forEach((cells, row) => {
      cells.forEach((character, column) => {
        const entry = legend.get(character);
        const position = { level, column, row };
        if (entry && !('area' in entry)) {
          addTo(drawn.solids, entry.building, position);
        } else if (entry) {
          addTo(drawn.areas, entry.area, position);
          if (entry.marker !== undefined) {
            addTo(drawn.markers, character, position);
          }
        } else if (character === mapSymbols.door) {
          const across = walkable(column - 1, row) && walkable(column + 1, row);
          const along = walkable(column, row - 1) && walkable(column, row + 1);
          if (!across && !along) {
            rows.error(`[${row}]`, `the door at column ${column} needs walkable cells on opposite sides`);
          }
        } else if (!symbols.has(character)) {
          rows.error(`[${row}]`, `"${character}" at column ${column} is not in the legend`);
        }
      });
    });
  }
  return drawn;
}

/** How many separate pieces a set of cells on one floor makes, joining cells that share a side. */
function countParts(cells: readonly CellPosition[]): number {
  const unvisited = new Set(cells.map((cell) => `${cell.column},${cell.row}`));
  let parts = 0;
  for (const cell of cells) {
    const key = `${cell.column},${cell.row}`;
    if (!unvisited.has(key)) continue;
    parts++;
    unvisited.delete(key);
    const queue = [cell];
    for (let next = queue.pop(); next; next = queue.pop()) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const neighbour = `${next.column + dc},${next.row + dr}`;
        if (unvisited.delete(neighbour)) {
          queue.push({ level: next.level, column: next.column + dc, row: next.row + dr });
        }
      }
    }
  }
  return parts;
}

/** Checks a map for authoring errors, reporting each as `path: message` like level errors. */
export function validateMap(map: Fields, check: Validator): void {
  expectFields(map, check, ['cellSize', 'storeyHeight', 'legend', 'floors', 'links', 'buildings', 'start']);
  expectNumber(map, check, 'cellSize', { min: 0.1 });
  expectNumber(map, check, 'storeyHeight', { min: 1 });
  const legend = checkLegend(map, check);
  const floors = checkFloors(map, check);
  const drawn = readFloors(floors, legend, check);

  const markers = new Map<string, CellPosition>();
  for (const [character, entry] of legend) {
    const marker = 'marker' in entry ? entry.marker : undefined;
    const marked = drawn.markers.get(character)?.length ?? 0;
    if (marker !== undefined && marked > 1) {
      check.at('legend').error(character, `marker "${marker}" is drawn ${marked} times; a marker is one cell`);
    }
    if (marker !== undefined && marked === 1) {
      markers.set(marker, drawn.markers.get(character)![0]);
    }
    if (floors.length > 0 && !floors.some(({ grid }) => grid.some((cells) => cells.includes(character)))) {
      check.at('legend').error(character, 'is not drawn on any floor');
    }
  }

  const levelOf = new Map<string, number>();
  for (const [area, cells] of drawn.areas) {
    const levels = [...new Set(cells.map((cell) => cell.level))].sort((a, b) => a - b);
    if (levels.length > 1) {
      check.error('legend', `area "${area}" is drawn on floors ${levels.join(' and ')}; an area is on one floor`);
      continue;
    }
    levelOf.set(area, levels[0]);
    const parts = countParts(cells);
    if (parts > 1) {
      check.error('legend', `area "${area}" is drawn in ${parts} separate parts on floor ${levels[0]}`);
    }
  }

  const linkIds = new Set<string>();
  expectObjects(
    map,
    check,
    'links',
    (link, nested) => {
      expectFields(link, nested, ['id', 'kind', 'between']);
      expectText(link, nested, 'id');
      if (typeof link.id === 'string') {
        if (linkIds.has(link.id)) {
          nested.error('id', `"${link.id}" is listed twice`);
        }
        linkIds.add(link.id);
      }
      expectOneOf(link, nested, 'kind', linkKinds);
      const between = expectList(link, nested, 'between');
      if (Array.isArray(link.between) && between.length !== 2) {
        nested.error('between', 'must list two markers');
        return;
      }
      const ends = between.map((marker, index) => {
        const found = typeof marker === 'string' ? markers.get(marker) : undefined;
        if (!found) {
          nested.at('between').error(`[${index}]`, typeof marker === 'string' ? `no marker "${marker}"` : 'must be text');
        }
        return found;
      });
      if (ends[0] && ends[1] && Math.abs(ends[0].level - ends[1].level) !== 1) {
        nested.error('between', `"${String(between[0])}" and "${String(between[1])}" must be on floors next to each other`);
      }
    },
    { optional: true },
  );

  const buildingOf = new Map<string, string>();
  const buildingIds = new Set<string>();
  expectObjects(
    map,
    check,
    'buildings',
    (building, nested) => {
      expectFields(building, nested, ['id', 'storeys', 'areas', 'private', 'glazed']);
      expectBoolean(building, nested, 'private', { optional: true });
      expectBoolean(building, nested, 'glazed', { optional: true });
      expectText(building, nested, 'id');
      const id = typeof building.id === 'string' ? building.id : '';
      if (buildingIds.has(id)) {
        nested.error('id', `"${id}" is listed twice`);
      }
      buildingIds.add(id);
      expectNumber(building, nested, 'storeys', { min: 1, whole: true });
      const storeys = typeof building.storeys === 'number' ? building.storeys : Infinity;
      const areas = expectList(building, nested, 'areas', { optional: true });
      if (areas.length === 0 && !drawn.solids.has(id)) {
        nested.error('areas', 'needs at least one area, unless the legend draws the building solid');
      }
      areas.forEach((area, index) => {
        const inner = nested.at('areas');
        if (typeof area !== 'string' || !drawn.areas.has(area)) {
          inner.error(`[${index}]`, typeof area === 'string' ? `no area "${area}" on the map` : 'must be text');
          return;
        }
        const other = buildingOf.get(area);
        if (other !== undefined) {
          inner.error(`[${index}]`, `"${area}" is already in building "${other}"`);
        }
        buildingOf.set(area, id);
        const level = levelOf.get(area);
        if (level !== undefined && level > storeys) {
          inner.error(`[${index}]`, `"${area}" is on floor ${level}, above the roof (floor ${storeys})`);
        }
      });
    },
    { optional: true },
  );
  for (const [area, level] of levelOf) {
    if (level !== 0 && !buildingOf.has(area)) {
      check.error('legend', `area "${area}" is on floor ${level}, off the street, so it must be in a building`);
    }
  }
  for (const [character, entry] of legend) {
    if ('area' in entry) continue;
    if (!buildingIds.has(entry.building)) {
      check.at('legend').at(character).error('building', `no building "${entry.building}"`);
    }
    const levels = new Set((drawn.solids.get(entry.building) ?? []).map((cell) => cell.level));
    if ([...levels].some((level) => level !== 0)) {
      check.at('legend').error(character, `building "${entry.building}" is drawn solid off the street; solid cells are its footprint on floor 0`);
    }
  }

  const start = expectObject(map, check, 'start');
  if (start) {
    const nested = check.at('start');
    expectFields(start, nested, ['marker', 'facing']);
    expectText(start, nested, 'marker');
    if (typeof start.marker === 'string' && start.marker !== '' && !markers.has(start.marker)) {
      nested.error('marker', `no marker "${start.marker}"`);
    }
    expectOneOf(start, nested, 'facing', facings);
  }
}

/** Validates a map and reads it into cells, areas and markers. Throws with every error listed. */
export function parseMap(definition: MapDefinition): BlockMap {
  const errors: string[] = [];
  validateMap(definition as unknown as Fields, createValidator(new RuleRegistry(), () => true, (error) => errors.push(error)));
  if (errors.length > 0) {
    throw new Error(`The map has errors:\n${errors.map((error) => `  ${error}`).join('\n')}`);
  }

  const legendCells = new Map<string, MapCell>(
    Object.entries(definition.legend).map(([character, entry]): [string, MapCell] => [
      character,
      'area' in entry ? { kind: 'floor', ...entry } : { kind: 'solid', building: entry.building },
    ]),
  );
  const columns = characters(definition.floors[0].rows[0]).length;
  const rows = definition.floors[0].rows.length;
  const buildingOf = new Map(
    (definition.buildings ?? []).flatMap((building) => (building.areas ?? []).map((area): [string, string] => [area, building.id])),
  );
  const areas = new Map<string, { id: string; level: number; building?: string; cells: CellPosition[] }>();
  const markers = new Map<string, MapMarker>();

  const floors = [...definition.floors]
    .sort((a, b) => a.level - b.level)
    .map(({ level, rows: grid }): MapFloor => {
      const cells = grid.flatMap((row, rowIndex) =>
        characters(row).map((character, column) => {
          const cell = symbolCells.get(character) ?? legendCells.get(character)!;
          if (cell.area !== undefined) {
            const area = areas.get(cell.area) ?? { id: cell.area, level, building: buildingOf.get(cell.area), cells: [] };
            area.cells.push({ level, column, row: rowIndex });
            areas.set(cell.area, area);
          }
          if (cell.marker !== undefined) {
            markers.set(cell.marker, { id: cell.marker, area: cell.area!, level, column, row: rowIndex });
          }
          return cell;
        }),
      );
      return { level, cells };
    });

  return {
    cellSize: definition.cellSize,
    storeyHeight: definition.storeyHeight,
    columns,
    rows,
    floors,
    areas,
    markers,
    links: (definition.links ?? []).map((link) => ({
      id: link.id,
      kind: link.kind,
      between: [markers.get(link.between[0])!, markers.get(link.between[1])!],
    })),
    buildings: definition.buildings ?? [],
    start: { marker: markers.get(definition.start.marker)!, facing: definition.start.facing },
  };
}
