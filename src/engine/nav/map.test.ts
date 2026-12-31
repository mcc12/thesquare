import { describe, expect, it } from 'vitest';

import { createValidator, RuleRegistry, type Fields } from '../events/rules';
import { cellAt, cellCenter, isWalkable, parseMap, validateMap } from './map';
import { smallMap } from './testSupport';

/** The small map as plain, editable data. */
interface Draft {
  legend: Record<string, { area?: string; marker?: string; building?: string }>;
  floors: { level: number; rows: string[] }[];
  links: { id: string; kind: string; between: string[] }[];
  buildings: { id: string; storeys: number; areas?: string[] }[];
  start: { marker: string; facing: string };
}

function errorsIn(edit: (map: Draft) => void): string[] {
  const map = structuredClone(smallMap()) as unknown as Draft;
  edit(map);
  const errors: string[] = [];
  validateMap(map as unknown as Fields, createValidator(new RuleRegistry(), () => true, (error) => errors.push(error)));
  return errors;
}

describe('block maps', () => {
  it('reads cells, areas, markers, links and the start', () => {
    const map = parseMap(smallMap());

    expect(map).toMatchObject({ columns: 7, rows: 5, cellSize: 1, storeyHeight: 3 });
    expect(map.floors.map((floor) => floor.level)).toEqual([-1, 0]);
    expect(cellAt(map, { level: 0, column: 3, row: 3 })).toEqual({ kind: 'door' });
    expect(cellAt(map, { level: 0, column: 6, row: 2 })).toEqual({ kind: 'window' });
    expect(cellAt(map, { level: 0, column: 4, row: 1 })).toEqual({ kind: 'floor', area: 'shop', marker: 'shop-stair' });
    expect(cellAt(map, { level: -1, column: 2, row: 4 })).toEqual({ kind: 'nothing' });
    expect(cellAt(map, { level: 1, column: 2, row: 2 })).toEqual({ kind: 'nothing' });
    expect(cellAt(map, { level: 0, column: 7, row: 0 })).toEqual({ kind: 'nothing' });
    expect(isWalkable(cellAt(map, { level: 0, column: 3, row: 3 }))).toBe(true);
    expect(isWalkable(cellAt(map, { level: 0, column: 2, row: 3 }))).toBe(false);

    expect(map.areas.get('shop')).toMatchObject({ level: 0, building: 'shop' });
    expect(map.areas.get('shop')?.cells).toHaveLength(10);
    expect(map.areas.get('street')?.building).toBeUndefined();
    expect(map.markers.get('start')).toEqual({ id: 'start', area: 'street', level: 0, column: 3, row: 4 });
    expect(map.links[0].between.map((end) => end.id)).toEqual(['shop-stair', 'cellar-stair']);
    expect(map.start).toEqual({ marker: map.markers.get('start'), facing: 'north' });
    expect(cellCenter(map, { level: -1, column: 4, row: 1 })).toEqual({ x: 4.5, y: -3, z: 1.5 });
  });

  it('reads closed buildings as solid cells', () => {
    const base = smallMap();
    const map = parseMap({
      ...base,
      legend: { ...base.legend, k: { building: 'kiosk' } },
      floors: [{ level: 0, rows: base.floors[0].rows.map((row, index) => (index === 4 ? 'kssSsss' : row)) }, base.floors[1]],
      buildings: [...base.buildings!, { id: 'kiosk', storeys: 1 }],
    });

    expect(cellAt(map, { level: 0, column: 0, row: 4 })).toEqual({ kind: 'solid', building: 'kiosk' });
    expect(isWalkable(cellAt(map, { level: 0, column: 0, row: 4 }))).toBe(false);
    expect(map.areas.get('street')?.cells).toHaveLength(6);
  });

  it('accepts the small map', () => {
    expect(errorsIn(() => {})).toEqual([]);
  });

  it.each<[string, (map: Draft) => void, string]>([
    ['a row of the wrong width', (map) => (map.floors[0].rows[2] = '#hhhh='), 'floors[0].rows[2]: is 6 cells wide; every row must be 7, like floors[0].rows[0]'],
    ['a floor with too few rows', (map) => map.floors[1].rows.pop(), 'floors[1].rows: has 4 rows; every floor must have 5, like floors[0]'],
    ['a character not in the legend', (map) => (map.floors[0].rows[2] = '#hqhhh='), 'floors[0].rows[2]: "q" at column 2 is not in the legend'],
    ['a door that leads nowhere', (map) => (map.floors[0].rows[3] = '+######'), 'floors[0].rows[3]: the door at column 0 needs walkable cells on opposite sides'],
    ['a floor listed twice', (map) => (map.floors[1].level = 0), 'floors[1].level: 0 is listed twice'],
    ['no street level', (map) => (map.floors[0].level = 1), 'floors: needs a street-level floor (level 0)'],
    ['a fixed symbol in the legend', (map) => (map.legend['#'] = { area: 'yard' }), 'legend.#: is a fixed symbol: " " is nothing, "#" a wall, "=" a window and "+" a door'],
    ['a long legend key', (map) => (map.legend.yd = { area: 'yard' }), 'legend.yd: must be one character'],
    ['an unused legend character', (map) => (map.legend.y = { area: 'yard' }), 'legend.y: is not drawn on any floor'],
    ['two characters for one area', (map) => (map.legend.H = { area: 'shop' }), 'legend.H.area: "shop" is already drawn with "h"'],
    ['a marker name used twice', (map) => (map.legend.T = { area: 'shop', marker: 'start' }), 'legend.T.marker: "start" is also "S"'],
    ['a marker drawn twice', (map) => (map.floors[0].rows[2] = '#h1hhh='), 'legend.1: marker "shop-stair" is drawn 2 times; a marker is one cell'],
    [
      'an area on two floors',
      (map) => (map.floors[1].rows[2] = '#hhhhh#'),
      'legend: area "shop" is drawn on floors -1 and 0; an area is on one floor',
    ],
    ['an area in pieces', (map) => (map.floors[0].rows[4] = 'ss#Ssss'), 'legend: area "street" is drawn in 2 separate parts on floor 0'],
    ['an unknown link marker', (map) => (map.links[0].between[1] = 'attic'), 'links[0].between[1]: no marker "attic"'],
    ['a link with one end', (map) => map.links[0].between.pop(), 'links[0].between: must list two markers'],
    [
      'a link on one floor',
      (map) => (map.links[0].between = ['shop-stair', 'start']),
      'links[0].between: "shop-stair" and "start" must be on floors next to each other',
    ],
    ['a link of an unknown kind', (map) => (map.links[0].kind = 'slide'), 'links[0].kind: must be "stair", "ladder" or "hatch"'],
    ['a building with an unknown area', (map) => map.buildings[0].areas!.push('attic'), 'buildings[0].areas[2]: no area "attic" on the map'],
    [
      'an area in two buildings',
      (map) => map.buildings.push({ id: 'store', storeys: 1, areas: ['cellar'] }),
      'buildings[1].areas[0]: "cellar" is already in building "shop"',
    ],
    [
      'an area above the roof',
      (map) => {
        map.floors[1].level = 2;
        map.buildings[0].storeys = 1;
        map.links = [];
      },
      'buildings[0].areas[1]: "cellar" is on floor 2, above the roof (floor 1)',
    ],
    [
      'a solid cell of an unlisted building',
      (map) => {
        map.legend.k = { building: 'kiosk' };
        map.floors[0].rows[4] = 'kssSsss';
      },
      'legend.k.building: no building "kiosk"',
    ],
    [
      'a solid cell with an area',
      (map) => (map.legend.k = { building: 'kiosk', area: 'street' }),
      'legend.k.building: marks solid cells, so it cannot have an area or marker',
    ],
    [
      'a building with no areas or solid cells',
      (map) => map.buildings.push({ id: 'kiosk', storeys: 1 }),
      'buildings[1].areas: needs at least one area, unless the legend draws the building solid',
    ],
    [
      'a solid cell off the street',
      (map) => {
        map.legend.k = { building: 'shop' };
        map.floors[1].rows[4] = 'k      ';
      },
      'legend.k: building "shop" is drawn solid off the street; solid cells are its footprint on floor 0',
    ],
    [
      'a door blocked by a solid cell',
      (map) => {
        map.legend.k = { building: 'shop' };
        map.floors[0].rows[2] = '#hhkhh=';
      },
      'floors[0].rows[3]: the door at column 3 needs walkable cells on opposite sides',
    ],
    ['a cellar outside any building', (map) => (map.buildings = []), 'legend: area "cellar" is on floor -1, off the street, so it must be in a building'],
    ['an unknown start', (map) => (map.start.marker = 'roof'), 'start.marker: no marker "roof"'],
    ['a start facing nowhere', (map) => (map.start.facing = 'up'), 'start.facing: must be "north", "east", "south" or "west"'],
  ])('reports %s', (_name, edit, error) => {
    expect(errorsIn(edit)).toContain(error);
  });

  it('refuses to parse a broken map', () => {
    const map = { ...smallMap(), start: { marker: 'roof', facing: 'north' as const } };

    expect(() => parseMap(map)).toThrow('The map has errors:\n  start.marker: no marker "roof"');
  });
});
