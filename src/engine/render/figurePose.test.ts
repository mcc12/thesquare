import { describe, expect, it } from 'vitest';

import type { DetectivePose } from '../sim/detective';
import type { BlockLadder } from './blockModel';
import { figurePose } from './figurePose';

const pose = (overrides: Partial<DetectivePose>): DetectivePose => ({
  level: 0,
  x: 0,
  y: 0,
  z: 0,
  facing: { x: 0, z: 1 },
  climbing: null,
  ...overrides,
});

/** A ladder up a wall at z = 1, from the south side to a roof 3 m up. */
const ladder: BlockLadder = {
  lower: { x: 0, y: 0, z: 2 },
  upper: { x: 0, y: 3, z: 0 },
  path: [
    { x: 0, y: 0, z: 2 },
    { x: 0, y: 0, z: 1.2 },
    { x: 0, y: 4, z: 1.2 },
    { x: 0, y: 4, z: 0.8 },
    { x: 0, y: 3, z: 0 },
  ],
};

describe('figurePose', () => {
  it('moves between poses and turns the short way round', () => {
    const placed = figurePose(
      pose({ x: 1, facing: { x: 0.1, z: -1 } }),
      pose({ x: 2, z: 1, facing: { x: -0.1, z: -1 } }),
      0.5,
      [],
    );

    expect(placed.x).toBeCloseTo(1.5);
    expect(placed.z).toBeCloseTo(0.5);
    expect(Math.abs(Math.cos(placed.yaw) + 1)).toBeLessThan(1e-9);
  });

  it('climbs a ladder up the wall and over the top, facing the wall', () => {
    const halfway = pose({ y: 1.5, z: 1, climbing: 'ladder', facing: { x: 0, z: -1 } });
    const placed = figurePose(halfway, halfway, 0, [ladder]);
    const length = 0.8 + 4 + 0.4 + Math.hypot(0.8, 1);

    expect(placed.z).toBeCloseTo(1.2);
    expect(placed.y).toBeCloseTo(length / 2 - 0.8);
    expect(Math.cos(placed.yaw)).toBeCloseTo(-1);

    const goingDown = figurePose(halfway, { ...halfway, facing: { x: 0, z: 1 } }, 1, [ladder]);
    expect(Math.cos(goingDown.yaw)).toBeCloseTo(-1);
  });
});
