import { describe, expect, it } from 'vitest';

import { parseMap, type MapDefinition } from '../nav/map';
import { buildBlockModel, isFlat, meshArrays, type BlockModel, type Box, type Vec3 } from './blockModel';

/**
 * A two-storey shop drawn only at street level: a window and a door at the front, a partition
 * with a door to the back room, and a stair from the back room east down to a cellar.
 */
const shopMap = (): MapDefinition => ({
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    h: { area: 'shop' },
    b: { area: 'back' },
    '1': { area: 'back', marker: 'stair-head' },
    c: { area: 'cellar' },
    '2': { area: 'cellar', marker: 'stair-foot' },
  },
  floors: [
    {
      level: 0,
      rows: [
        'ssssSssss',
        '#=#+#####',
        '#hhh#bbb#',
        '#hhh+1  #',
        '#hhh#bbb#',
        '#########',
      ],
    },
    {
      level: -1,
      rows: [
        '         ',
        '    #####',
        '    #ccc#',
        '    #c#2#',
        '    #ccc#',
        '    #####',
      ],
    },
  ],
  links: [{ id: 'cellar-stair', kind: 'stair', between: ['stair-head', 'stair-foot'] }],
  buildings: [{ id: 'shop', storeys: 2, areas: ['shop', 'back', 'cellar'] }],
  start: { marker: 'start', facing: 'south' },
});

const map = parseMap(shopMap());
const model = buildBlockModel(map);
const h = map.storeyHeight;
const lift = 0.02;

const contains = (box: Box, p: Vec3): boolean =>
  p.x >= box.min.x - 1e-6 &&
  p.x <= box.max.x + 1e-6 &&
  p.y >= box.min.y - 1e-6 &&
  p.y <= box.max.y + 1e-6 &&
  p.z >= box.min.z - 1e-6 &&
  p.z <= box.max.z + 1e-6;

/** The materials of the solid pieces at a point. */
const solidAt = (block: BlockModel, x: number, y: number, z: number): string[] =>
  block.pieces.filter((piece) => !isFlat(piece.box) && contains(piece.box, { x, y, z })).map((piece) => piece.material);

/** The materials of the surfaces at a height over a point. */
const surfaceAt = (block: BlockModel, x: number, y: number, z: number): string[] =>
  block.pieces.filter((piece) => isFlat(piece.box) && contains(piece.box, { x, y, z })).map((piece) => piece.material);

describe('buildBlockModel', () => {
  it('floors every walkable cell at its height', () => {
    const bare: string[] = [];
    for (const floor of map.floors) {
      floor.cells.forEach((cell, index) => {
        if (cell.kind !== 'floor' && cell.kind !== 'door') return;
        const [column, row] = [index % map.columns, Math.floor(index / map.columns)];
        const surfaces = surfaceAt(model, column + 0.5, floor.level * h + lift, row + 0.5);
        if (surfaces.length === 0) bare.push(`${floor.level},${column},${row}`);
      });
    }

    expect(bare).toEqual([]);
    expect(surfaceAt(model, 4.5, lift, 0.5)).toEqual(['pavement']);
    expect(surfaceAt(model, 2.5, lift, 2.5)).toEqual(['floor']);
  });

  it('leaves a doorway under a lintel and puts glass in a window', () => {
    expect(solidAt(model, 3.5, 1, 1.5)).toEqual([]);
    expect(solidAt(model, 3.5, 2.4, 1.5)).toEqual(['trim']);
    expect(solidAt(model, 3.5, 2.8, 1.5)).toEqual(['wall']);
    expect(solidAt(model, 1.5, 0.5, 1.5)).toEqual(['wall']);
    expect(solidAt(model, 1.5, 1.5, 1.5)).toEqual([expect.stringMatching(/glass/)]);
    expect(solidAt(model, 2.5, 1.5, 1.5)).toEqual(['wall']);
  });

  it('raises outer walls to the roof with windows and a parapet, but not partitions', () => {
    expect(solidAt(model, 0.5, 2 * h + 0.4, 3.5)).toEqual(['wall']);
    expect(solidAt(model, 0.5, 2 * h + 0.9, 3.5)).toEqual([]);
    expect(solidAt(model, 1.5, h + 1.5, 1.5)).toEqual([expect.stringMatching(/glass/)]);
    expect(solidAt(model, 3.5, h + 1.5, 1.5)).toEqual([expect.stringMatching(/glass/)]);

    expect(solidAt(model, 4.5, h - 0.1, 2.5)).toEqual(['wall']);
    expect(solidAt(model, 4.5, h + 0.1, 2.5)).toEqual([]);
  });

  it('roofs the whole building up to the middle of its outer walls, over the stairwell too', () => {
    const y = 2 * h + lift;
    const missing: string[] = [];
    for (let x = 0.25; x < 9; x += 0.5) {
      for (let z = 0.25; z < 6; z += 0.5) {
        const inside = x > 0.5 && x < 8.5 && z > 1.5 && z < 5.5;
        if (surfaceAt(model, x, y, z).length !== (inside ? 1 : 0)) missing.push(`${x},${z}`);
      }
    }

    expect(missing).toEqual([]);
  });

  it('builds the stair along its climb, through the wall below and under a cut in the floor above', () => {
    const steps = model.pieces.filter((piece) => piece.material === 'stair');
    const climb = (x: number): number => -h + (h * (7.5 - x)) / 2;

    expect(steps.length).toBeGreaterThan(8);
    for (const { box } of steps) {
      const x = (box.min.x + box.max.x) / 2;
      expect(Math.abs(box.max.y - climb(x))).toBeLessThan(0.15);
      expect(box.min.y).toBeCloseTo(-h);
      expect(box.min.z).toBeLessThan(3.5);
      expect(box.max.z).toBeGreaterThan(3.5);
    }
    expect(solidAt(model, 6.5, -h / 2, 3.5).filter((material) => material !== 'stair')).toEqual([]);
    expect(surfaceAt(model, 5.25, lift, 3.5)).toEqual(['floor']);
    expect(surfaceAt(model, 5.75, lift, 3.5)).toEqual([]);
  });

  it('hangs a lamp over the street side of the front door only', () => {
    expect(model.lamps).toHaveLength(1);
    const [{ position, buildings }] = model.lamps;
    expect(buildings).toEqual(['shop']);
    expect(position.x).toBeCloseTo(3.5);
    expect(position.y).toBeCloseTo(2.65);
    expect(position.z).toBeLessThan(1.35);
  });

  it('winds every triangle to face along its normal', () => {
    const { positions, normals, indices } = meshArrays(model.pieces.map((piece) => piece.box));
    const at = (index: number, array: Float32Array): Vec3 => ({ x: array[index * 3], y: array[index * 3 + 1], z: array[index * 3 + 2] });
    let wrong = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map((index) => at(index, positions));
      const n = at(indices[i], normals);
      const cross = {
        x: (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
        y: (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
        z: (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
      };
      if (cross.x * n.x + cross.y * n.y + cross.z * n.z <= 0) wrong++;
    }

    expect(indices.length).toBeGreaterThan(0);
    expect(wrong).toBe(0);
  });
});
