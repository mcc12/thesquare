import { describe, expect, it } from 'vitest';

import { Random } from './random';

const take = (random: Random, count: number): number[] => Array.from({ length: count }, () => random.next());

describe('Random', () => {
  it('repeats the same sequence for the same seed, and differs for another', () => {
    expect(take(Random.fromSeed(42), 20)).toEqual(take(Random.fromSeed(42), 20));
    expect(take(Random.fromSeed('sixpenny'), 20)).toEqual(take(Random.fromSeed('sixpenny'), 20));
    expect(take(Random.fromSeed(42), 20)).not.toEqual(take(Random.fromSeed(43), 20));
  });

  it('keeps the same output across versions, so saved levels replay the same', () => {
    const random = Random.fromSeed(1);
    expect(Array.from({ length: 4 }, () => random.int(0, 999_999))).toEqual([263228, 603402, 701973, 223715]);
  });

  it('continues the same sequence from a saved state', () => {
    const original = Random.fromSeed(7);
    take(original, 5);
    const restored = Random.fromState(original.state());

    expect(take(restored, 10)).toEqual(take(original, 10));
    expect(() => Random.fromState([1, 2, 3] as never)).toThrow(/four whole numbers/);
  });

  it('picks whole numbers within inclusive bounds, reaching both ends', () => {
    const random = Random.fromSeed(3);
    const seen = new Set(Array.from({ length: 500 }, () => random.int(-2, 2)));

    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
    expect(() => random.int(5, 4)).toThrow();
    expect(() => random.int(0, 1.5)).toThrow();
  });

  it('spreads values evenly enough for gameplay', () => {
    const random = Random.fromSeed(11);
    const values = take(random, 10_000);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });

  it('picks, shuffles and flips coins from the same stream', () => {
    const random = Random.fromSeed(5);
    const items = ['a', 'b', 'c', 'd'];

    expect(items).toContain(random.pick(items));
    expect(random.shuffle(items).sort()).toEqual(items);
    expect(random.chance(0)).toBe(false);
    expect(random.chance(1)).toBe(true);
    expect(() => random.pick([])).toThrow(/empty/);
  });
});
