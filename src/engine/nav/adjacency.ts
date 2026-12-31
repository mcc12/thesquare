import type { BlockMap, CellPosition } from './map';

const sides = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * The areas next to each area: those it opens straight on to, shares a door or window with, or is
 * joined to by a stair, ladder or hatch. A plain wall keeps areas apart.
 */
export function adjacentAreas(map: BlockMap): ReadonlyMap<string, ReadonlySet<string>> {
  const adjacent = new Map<string, Set<string>>([...map.areas.keys()].map((id) => [id, new Set()]));
  const join = (areas: readonly (string | undefined)[]): void => {
    for (const a of areas) {
      for (const b of areas) {
        if (a && b && a !== b) adjacent.get(a)!.add(b);
      }
    }
  };

  for (const floor of map.floors) {
    const areaAt = ({ column, row }: Pick<CellPosition, 'column' | 'row'>): string | undefined =>
      column >= 0 && row >= 0 && column < map.columns && row < map.rows
        ? floor.cells[row * map.columns + column].area
        : undefined;
    floor.cells.forEach((cell, at) => {
      const column = at % map.columns;
      const row = Math.floor(at / map.columns);
      const around = sides.map(([dc, dr]) => areaAt({ column: column + dc, row: row + dr }));
      if (cell.kind === 'door' || cell.kind === 'window') {
        join(around);
      } else {
        for (const next of around) join([cell.area, next]);
      }
    });
  }
  for (const { between } of map.links) join(between.map((end) => end.area));
  return adjacent;
}
