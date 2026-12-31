import { describe, expect, it } from 'vitest';

import type { GameEvent } from '../events/events';
import { recentLines } from './lines';

const said = (tick: number, npc: string, line: string): GameEvent => ({
  tick,
  seq: tick,
  type: 'npc-said',
  payload: { npc, line },
});

describe('recent lines', () => {
  it("keeps each NPC's latest line while it is fresh", () => {
    const log = [said(1, 'sal', 'old'), said(12, 'rosie', 'hello'), said(14, 'eddie', 'first'), said(15, 'eddie', 'second')];

    expect(recentLines(log, 20, 10)).toEqual([
      { npc: 'eddie', line: 'second' },
      { npc: 'rosie', line: 'hello' },
    ]);
    expect(recentLines(log, 22, 10)).toEqual([{ npc: 'eddie', line: 'second' }]);
  });
});
