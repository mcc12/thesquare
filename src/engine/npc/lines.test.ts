import { describe, expect, it } from 'vitest';

import type { GameEvent } from '../events/events';
import { recentLines, speakers } from './lines';

const heard = (tick: number, from: string, line: string, by = 'detective'): GameEvent => ({
  tick,
  seq: tick,
  type: 'heard',
  payload: { by, from, line },
});

describe('recent lines', () => {
  it("keeps each speaker's latest line the listener heard, while it is fresh", () => {
    const log = [
      heard(1, 'sal', 'old'),
      heard(12, 'rosie', 'hello'),
      heard(14, 'eddie', 'first'),
      heard(15, 'eddie', 'second'),
      heard(16, 'lou', 'secret', 'doyle'),
    ];

    expect(recentLines(log, 'detective', 20, 10)).toEqual([
      { from: 'eddie', line: 'second' },
      { from: 'rosie', line: 'hello' },
    ]);
    expect(recentLines(log, 'detective', 22, 10)).toEqual([{ from: 'eddie', line: 'second' }]);
  });

  it('counts anyone heard by anybody as speaking, while it is fresh', () => {
    const log = [heard(1, 'sal', 'old'), heard(16, 'lou', 'secret', 'doyle')];

    expect([...speakers(log, 20, 10)]).toEqual(['lou']);
  });
});
