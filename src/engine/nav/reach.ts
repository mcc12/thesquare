import { cellAt, isWalkable, type BlockMap, type CellPosition } from './map';

/** A cell as text, such as "-1,4,2", for sets and maps. */
export const cellKey = ({ level, column, row }: CellPosition): string => `${level},${column},${row}`;

const sides = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Every walkable cell, from the lowest floor up, row by row. */
export function walkableCells(map: BlockMap): CellPosition[] {
  return map.floors.flatMap(({ level, cells }) =>
    cells.flatMap((cell, index) =>
      isWalkable(cell) ? [{ level, column: index % map.columns, row: Math.floor(index / map.columns) }] : [],
    ),
  );
}

/**
 * The walkable cells that can be reached from a cell, stepping to cells that share a side or
 * along links between floors. Returns their `cellKey`s, including the first cell's.
 */
export function reachableFrom(map: BlockMap, from: CellPosition): Set<string> {
  const linked = new Map<string, CellPosition[]>();
  for (const { between: [a, b] } of map.links) {
    linked.set(cellKey(a), [...(linked.get(cellKey(a)) ?? []), b]);
    linked.set(cellKey(b), [...(linked.get(cellKey(b)) ?? []), a]);
  }
  const reached = new Set<string>();
  if (!isWalkable(cellAt(map, from))) return reached;
  reached.add(cellKey(from));
  const queue: CellPosition[] = [from];
  for (let cell = queue.pop(); cell; cell = queue.pop()) {
    const { level, column, row } = cell;
    const next = [
      ...sides.map(([dc, dr]) => ({ level, column: column + dc, row: row + dr })),
      ...(linked.get(cellKey(cell)) ?? []),
    ];
    for (const position of next) {
      const key = cellKey(position);
      if (!reached.has(key) && isWalkable(cellAt(map, position))) {
        reached.add(key);
        queue.push(position);
      }
    }
  }
  return reached;
}
