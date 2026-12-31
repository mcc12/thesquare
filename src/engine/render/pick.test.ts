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

  it('misses everything when looking at the sky', () => {
    expect(pickBlock(model.pieces, { x: 4, y: 20, z: 4 }, { x: 0, y: 1, z: 0 })).toBeNull();
  });

  it('takes a stair that is clicked, to the floor the detective is not on', () => {
    const step = model.pieces.find((piece) => piece.link === 0)!;
    const down = { x: 0, y: -1, z: 0 };
    const above = { x: (step.box.min.x + step.box.max.x) / 2, y: 20, z: (step.box.min.z + step.box.max.z) / 2 };
    const hit = pickBlock([step], above, down)!;

    expect(walkTargetAt(grid, hit, down, 0)).toEqual(grid.pointAt(map.links[0]!.between[1]));
    expect(walkTargetAt(grid, hit, down, -1)).toEqual(grid.pointAt(map.links[0]!.between[0]));
  });

  it('catches a tap between the rungs of a ladder', () => {
    const definition = shopMap();
    const laddered = buildBlockModel(parseMap({ ...definition, links: [{ ...definition.links![0]!, kind: 'ladder' }] }));
    const [tap] = laddered.tapTargets;
    const mid = (axis: 'x' | 'y' | 'z') => (tap!.box.min[axis] + tap!.box.max[axis]) / 2;

    const hit = pickBlock(laddered.tapTargets, { x: mid('x') - 5, y: mid('y'), z: mid('z') }, { x: 1, y: 0, z: 0 });

    expect(hit?.link).toBe(0);
  });
});
