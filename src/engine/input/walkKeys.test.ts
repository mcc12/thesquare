import { describe, expect, it } from 'vitest';

import { WalkKeys } from './walkKeys';

const north = { x: 0, z: -1 };
const east = { x: 1, z: 0 };
const world = {};

const direction = (keys: WalkKeys, forward = north, loop: object = world) => {
  const intent = keys.intent(forward, loop);
  return intent && intent.type === 'walk' ? intent.direction : null;
};

describe('walking with keys', () => {
  it('walks relative to the way the camera looks', () => {
    const keys = new WalkKeys();
    keys.press('KeyD');

    expect(direction(keys)).toEqual({ x: 1, z: 0 });
    expect(direction(keys, east)).toEqual({ x: 0, z: 1 });
  });

  it('speaks only when the direction changes, and stops once on release', () => {
    const keys = new WalkKeys();
    expect(direction(keys)).toBeNull();

    keys.press('ArrowUp');
    keys.press('KeyW');
    expect(direction(keys)).toEqual({ x: 0, z: -1 });
    expect(direction(keys)).toBeNull();

    keys.clear();
    expect(direction(keys)).toEqual({ x: 0, z: 0 });
    expect(direction(keys)).toBeNull();
  });

  it('tells a new loop about keys still held', () => {
    const keys = new WalkKeys();
    keys.press('KeyW');
    direction(keys);

    expect(direction(keys, north, {})).toEqual({ x: 0, z: -1 });
  });
});
