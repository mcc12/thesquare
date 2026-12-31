import { describe, expect, it } from 'vitest';

import { createRuleRegistry, loadLevel, loadLevelOrThrow } from '../../engine/loader/load';
import { cellAt } from '../../engine/nav/map';
import { NavGrid } from '../../engine/nav/path';
import { cellKey, reachableFrom, walkableCells } from '../../engine/nav/reach';
import { level1 } from './level1';
import { manifest } from './manifest';

const rules = createRuleRegistry(manifest);

describe('the Sixpenny Block', () => {
  it('is a valid level', () => {
    const result = loadLevel(level1, { rules });

    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(manifest.levels).toContain(level1);
  });

  it('has a place for every area on the map', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;

    expect([...map.areas.keys()].sort()).toEqual(level1.places.map((place) => place.id).sort());
  });

  it('can be walked from the diner counter to every walkable cell', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;
    const reached = reachableFrom(map, map.start.marker);
    const unreached = walkableCells(map).filter((cell) => !reached.has(cellKey(cell)));

    expect(cellAt(map, map.start.marker)).toMatchObject({ area: 'diner', marker: 'diner-counter' });
    expect(unreached.map((cell) => `${cellKey(cell)} ${cellAt(map, cell).area ?? 'door'}`)).toEqual([]);
  });

  it('finds routes across the block in under 2 ms', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;
    const grid = new NavGrid(map);
    const spot = (marker: string) => grid.pointAt(map.markers.get(marker)!);
    const trips = [
      [grid.pointAt({ level: 0, column: 46, row: 32 }), spot('speakeasy-stage')],
      [spot('phone'), spot('pruitt-window')],
    ] as const;
    const routes = trips.map(([from, to]) => grid.route(from, to));

    const runs = 50;
    const started = performance.now();
    for (let run = 0; run < runs; run++) {
      for (const [from, to] of trips) grid.route(from, to);
    }
    const each = (performance.now() - started) / (runs * trips.length);

    expect(routes.map((route) => route?.at(-1))).toEqual(trips.map(([, to]) => to));
    expect(routes.map((route) => [...new Set(route!.map((point) => point.level))])).toEqual([
      [0, -1],
      [0, 1],
    ]);
    expect(each).toBeLessThan(2);
  });
});
