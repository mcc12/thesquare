/** The generator's full state. Saving it and restoring later continues the same sequence. */
export type RandomState = readonly [number, number, number, number];

/** FNV-1a, so a level can be seeded with a readable string. */
function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return hash >>> 0;
}

/** SplitMix32, to spread one seed across the four state words. */
function splitMix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 16), 0x21f0aaad);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
    return (mixed ^ (mixed >>> 15)) >>> 0;
  };
}

/**
 * The simulation's only source of randomness: a seeded SFC32 generator. The same seed always
 * gives the same sequence, which keeps loops reproducible. Changing the algorithm would change
 * every level's behavior, so a test pins its output.
 */
export class Random {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  private constructor([a, b, c, d]: RandomState) {
    this.a = a | 0;
    this.b = b | 0;
    this.c = c | 0;
    this.d = d | 0;
  }

  static fromSeed(seed: number | string): Random {
    const next = splitMix32(typeof seed === 'string' ? hashString(seed) : seed);
    const random = new Random([next(), next(), next(), next()]);
    for (let warmUp = 0; warmUp < 12; warmUp += 1) {
      random.nextUint32();
    }
    return random;
  }

  static fromState(state: RandomState): Random {
    if (state.length !== 4 || !state.every(Number.isInteger)) {
      throw new Error('Random state must be four whole numbers');
    }
    return new Random(state);
  }

  state(): RandomState {
    return [this.a, this.b, this.c, this.d];
  }

  /** A number from 0 (inclusive) to 1 (exclusive). */
  next(): number {
    return this.nextUint32() / 0x1_0000_0000;
  }

  /** A whole number from `min` to `max`, both inclusive. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`Cannot pick a whole number from ${min} to ${max}`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with the given probability, from 0 to 1. */
  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty list');
    }
    return items[this.int(0, items.length - 1)];
  }

  /** A shuffled copy of `items`. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swap = this.int(0, index);
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }
    return copy;
  }

  private nextUint32(): number {
    const sum = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + sum) | 0;
    return sum >>> 0;
  }
}
