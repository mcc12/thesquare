import { describe, expect, it } from 'vitest';

import { parseMap } from '../nav/map';
import { NavGrid } from '../nav/path';
import { buildBlockModel, type Vec3 } from './blockModel';
import { pickBlock, walkTargetAt } from './pick';
import { shopMap } from './testSupport';

const map = parseMap(shopMap());
const model = buildBlockModel(map);
const grid = new NavGrid(map);

/** Clicks by looking from `from` at `to`. */
function click(from: Vec3, to: Vec3) {
  const direction = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const length = Math.hypot(direction.x, direction.y, direction.z);
  const unit = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
  const hit = pickBlock(model.pieces, from, unit);
  return hit && walkTargetAt(grid, hit, unit);
}

describe('clicking the block', () => {
  it('walks to a spot clicked on the floor', () => {
    const target = click({ x: 4.5, y: 10, z: -4 }, { x: 4.6, y: 0.02, z: 0.4 });

    expect(target?.level).toBe(0);
    expect(target?.x).toBeCloseTo(4.6, 1);
    expect(target?.z).toBeCloseTo(0.4, 1);
  });

  it('walks to the foot of a wall clicked from the street', () => {
    const target = click({ x: 6.5, y: 1.5, z: -5 }, { x: 6.5, y: 4.5, z: 1.5 });

    expect(target).toMatchObject({ level: 0 });
    expect(target!.z).toBeLessThan(1);
  });

  it('ignores a roof with nowhere to stand', () => {
    expect(click({ x: 2.5, y: 20, z: 3.5 }, { x: 2.5, y: 6, z: 3.5 })).toBeNull();
  });

  it('looks past hidden pieces to the floor inside', () => {
    const from = { x: 2.5, y: 20, z: 3.5 };
    const hit = pickBlock(model.pieces, from, { x: 0, y: -1, z: 0 }, (piece) => piece.level > 0)!;

    expect(walkTargetAt(grid, hit, { x: 0, y: -1, z: 0 })).toEqual({ level: 0, x: 2.5, z: 3.5 });
  });

  it('misses everything when looking at the sky', () => {
    expect(pickBlock(model.pieces, { x: 4, y: 20, z: 4 }, { x: 0, y: 1, z: 0 })).toBeNull();
  });
});
