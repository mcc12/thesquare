import { describe, expect, it } from 'vitest';

import { parseMap } from './map';
import { cellKey, reachableFrom, walkableCells } from './reach';
import { smallMap } from './testSupport';

describe('reaching cells', () => {
  it('walks through doors and along links to every walkable cell', () => {
    const map = parseMap(smallMap());
    const reached = reachableFrom(map, map.start.marker);

    expect(walkableCells(map)).toHaveLength(28);
    expect([...reached].sort()).toEqual(walkableCells(map).map(cellKey).sort());
    expect(reached).toContain('-1,4,1');
  });

  it('stops where there is no way through', () => {
    const base = smallMap();
    const walledIn = base.floors[0].rows.map((row, index) => (index === 3 ? '#######' : row));
    const map = parseMap({ ...base, links: [], floors: [{ level: 0, rows: walledIn }, base.floors[1]] });

    expect(reachableFrom(map, map.start.marker).size).toBe(7);
    expect(reachableFrom(map, { level: 0, column: 0, row: 0 }).size).toBe(0);
  });
});
