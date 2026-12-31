import { describe, expect, it } from 'vitest';

import { createRuleRegistry, defineLevel, loadLevelOrThrow } from '../loader/load';
import { LoopController } from './loop';
import { Waiting, waitTimes } from './wait';
import { createTimeScale } from './time';

const rules = createRuleRegistry();

/** A bell rings at 23:03; the loop ends at 23:20. */
const level = loadLevelOrThrow(
  defineLevel({
    id: 'bell',
    seed: 'bell',
    time: { start: '23:00', ticksPerMinute: 100 },
    loop: {
      endsAfter: [{ type: 'never' }],
      aftermathMinutes: 1,
      hardLimitMinutes: 20,
      win: [{ type: 'fact', key: 'bell.won', equals: true }],
    },
    facts: { 'bell.won': false },
    places: [{ id: 'street' }],
    travel: { defaultMinutes: 1 },
    npcs: [],
    triggers: [{ id: 'bell', when: { type: 'clock', where: { time: '23:03' } }, then: [{ type: 'emit', event: 'rang' }] }],
  }),
  { rules },
);

const setUp = () => {
  const loop = new LoopController(level, rules);
  return { loop, waiting: new Waiting(loop, () => void loop.step()) };
};

describe('waiting', () => {
  it('ends up exactly where running tick by tick would, at the chosen time', () => {
    const { loop, waiting } = setUp();
    const realTime = new LoopController(level, rules);

    waiting.start(500);
    while (waiting.active) waiting.advance(100);
    realTime.run(500);

    expect(loop.world.elapsed).toBe(500);
    expect(loop.world.events.log).toEqual(realTime.world.events.log);
  });

  it('runs 40 times faster than real time, without trying to catch up after a long frame', () => {
    const { loop, waiting } = setUp();
    waiting.start(10_000);

    waiting.advance(50);
    expect(loop.world.elapsed).toBe(20);
    waiting.advance(60_000);
    expect(loop.world.elapsed).toBe(120);
  });

  it('stops at the end of the loop, and when told', () => {
    const { loop, waiting } = setUp();

    waiting.start(100);
    waiting.stop();
    waiting.advance(1000);
    expect(loop.world.elapsed).toBe(0);

    waiting.start(10_000);
    while (waiting.active) waiting.advance(100);
    expect(loop.outcome).not.toBeNull();
    expect(loop.world.elapsed).toBe(2000);
  });
});

describe('wait times', () => {
  const time = createTimeScale('23:00', 100);

  it('offers the next five-minute marks, up to the limit', () => {
    expect(waitTimes(time, 0, 10_000, 3)).toEqual([500, 1000, 1500]);
    expect(waitTimes(time, 499, 10_000, 2)).toEqual([500, 1000]);
    expect(waitTimes(time, 1520, 2500)).toEqual([2000, 2500]);
  });
});
