import { describe, expect, it } from 'vitest';

import { parseMap, type BlockMap } from './map';
import { NavGrid, type NavPoint } from './path';
import { smallMap } from './testSupport';

/** A one-floor map: "." is a room, "S" the start in it and "o" a closet. */
function plan(...rows: string[]): BlockMap {
  const drawn = rows.join('');
  return parseMap({
    cellSize: 1,
    storeyHeight: 3,
    legend: {
      '.': { area: 'room' },
      S: { area: 'room', marker: 'start' },
      ...(drawn.includes('o') ? { o: { area: 'closet' } } : {}),
    },
    floors: [{ level: 0, rows }],
    start: { marker: 'start', facing: 'north' },
  });
}

const at = (column: number, row: number, level = 0): NavPoint => ({ level, x: column + 0.5, z: row + 0.5 });

/** Every stretch of a route on one floor is a clear straight line. */
function expectClear(grid: NavGrid, route: readonly NavPoint[]): void {
  route.slice(1).forEach((point, index) => {
    const previous = route[index];
    if (point.level === previous.level) {
      expect(grid.lineOfSight(previous, point), `${JSON.stringify(previous)} to ${JSON.stringify(point)}`).toBe(true);
    }
  });
}

describe('navigation', () => {
  it('walks straight across an open room', () => {
    const grid = new NavGrid(plan('#######', '#S....#', '#.....#', '#.....#', '#######'));
    const from = { level: 0, x: 1.2, z: 1.3 };
    const to = { level: 0, x: 5.7, z: 3.6 };
    const near = { level: 0, x: 1.8, z: 1.9 };

    expect(grid.route(from, to)).toEqual([from, to]);
    expect(grid.route(from, near)).toEqual([from, near]);
    expect(grid.route(from, from)).toEqual([from]);
  });

  it('turns at corners without cutting them', () => {
    const grid = new NavGrid(plan('#####', '#S..#', '###.#', '  #.#', '  ###'));

    expect(grid.findCells({ level: 0, column: 1, row: 1 }, { level: 0, column: 3, row: 3 })).toEqual([
      { level: 0, column: 1, row: 1 },
      { level: 0, column: 2, row: 1 },
      { level: 0, column: 3, row: 1 },
      { level: 0, column: 3, row: 2 },
      { level: 0, column: 3, row: 3 },
    ]);
    expect(grid.route(at(1, 1), at(3, 3))).toEqual([at(1, 1), at(3, 1), at(3, 3)]);
  });

  it('never squeezes between walls that meet at a corner', () => {
    const grid = new NavGrid(plan('#####', '#.S##', '###o#', '#####'));

    expect(grid.lineOfSight(at(2, 1), at(3, 2))).toBe(false);
    expect(grid.findCells({ level: 0, column: 2, row: 1 }, { level: 0, column: 3, row: 2 })).toBeUndefined();
  });

  it('goes through doors and up and down links', () => {
    const map = parseMap(smallMap());
    const grid = new NavGrid(map);
    const from = grid.pointAt(map.start.marker);
    const to = at(1, 1, -1);
    const route = grid.route(from, to)!;
    const changes = route.slice(1).flatMap((point, index) => (point.level !== route[index].level ? [[route[index], point]] : []));

    expect(route[0]).toEqual(from);
    expect(route.at(-1)).toEqual(to);
    expect(changes).toEqual([[grid.pointAt(map.markers.get('shop-stair')!), grid.pointAt(map.markers.get('cellar-stair')!)]]);
    expectClear(grid, route);
    expect(grid.route(to, from)?.at(-1)).toEqual(from);
  });

  it('only goes inside a private building to start or end there', () => {
    const map = parseMap({
      cellSize: 1,
      storeyHeight: 3,
      legend: { s: { area: 'street' }, S: { area: 'street', marker: 'start' }, h: { area: 'shop' } },
      floors: [{ level: 0, rows: ['sssSsss', 's##+##s', 's#hhh#s', 's##+##s', 'sssssss'] }],
      buildings: [{ id: 'shop', storeys: 1, areas: ['shop'], private: true }],
      start: { marker: 'start', facing: 'south' },
    });
    const grid = new NavGrid(map);
    const entersShop = (from: NavPoint, to: NavPoint): boolean =>
      grid.findCells(grid.cellOf(from), grid.cellOf(to))!.some((cell) => cell.column === 3 && cell.row === 2);

    expect(entersShop(at(3, 0), at(3, 4))).toBe(false);
    expect(grid.route(at(3, 0), at(3, 4))!.length).toBeGreaterThan(2);
    expect(entersShop(at(3, 2), at(3, 4))).toBe(true);
    expect(entersShop(at(3, 0), at(2, 2))).toBe(true);
    expect(entersShop(at(3, 1), at(3, 4))).toBe(true);
  });

  it('breaks ties between equal routes the same way every time', () => {
    const map = plan('#######', '#.....#', '#S###.#', '#.....#', '#######');
    const from = { level: 0, column: 1, row: 2 };
    const to = { level: 0, column: 5, row: 2 };
    const first = new NavGrid(map).findCells(from, to);

    expect(first).toHaveLength(7);
    expect(new Set(first!.slice(1, -1).map((cell) => cell.row))).toEqual(new Set([3]));
    expect(new NavGrid(map).findCells(from, to)).toEqual(first);
  });

  it('finds no route to somewhere it cannot reach', () => {
    const grid = new NavGrid(plan('#######', '#S.#oo#', '#..#oo#', '#######'));

    expect(grid.findCells({ level: 0, column: 1, row: 1 }, { level: 0, column: 4, row: 1 })).toBeUndefined();
    expect(grid.findCells({ level: 0, column: 1, row: 1 }, { level: 0, column: 3, row: 1 })).toBeUndefined();
    expect(grid.findCells({ level: 0, column: 0, row: 0 }, { level: 0, column: 1, row: 1 })).toBeUndefined();
    expect(grid.findCells({ level: 0, column: 1, row: 1 }, { level: 2, column: 1, row: 1 })).toBeUndefined();
    expect(grid.route(at(1, 1), { level: 0, x: 40, z: 1 })).toBeUndefined();
  });
});
