import { describe, expect, it } from 'vitest';

import { FixedClock } from './clock';

function countingClock(options: { maxTicksPerFrame?: number } = {}) {
  const counter = { ticks: 0 };
  const clock = new FixedClock({ step: () => (counter.ticks += 1), ...options });
  return { clock, counter };
}

describe('FixedClock', () => {
  it('runs 10 ticks per second whatever the frame rate', () => {
    const at60fps = countingClock();
    const at24fps = countingClock();

    for (let frame = 0; frame < 60; frame += 1) at60fps.clock.advance(1000 / 60);
    for (let frame = 0; frame < 24; frame += 1) at24fps.clock.advance(1000 / 24);

    expect(at60fps.counter.ticks).toBe(10);
    expect(at24fps.counter.ticks).toBe(10);
  });

  it('carries part-ticks between frames and reports progress toward the next tick', () => {
    const { clock, counter } = countingClock();

    expect(clock.advance(40)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.4);
    expect(clock.advance(70)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.1);
    expect(counter.ticks).toBe(1);
  });

  it('ignores time while paused and resumes where it left off', () => {
    const { clock, counter } = countingClock();
    clock.advance(50);

    clock.paused = true;
    expect(clock.advance(5000)).toBe(0);
    expect(clock.run(10)).toBe(0);

    clock.paused = false;
    expect(clock.advance(50)).toBe(1);
    expect(counter.ticks).toBe(1);
  });

  it('caps the ticks in one frame and drops the backlog after a stall', () => {
    const { clock, counter } = countingClock({ maxTicksPerFrame: 3 });

    expect(clock.advance(10_050)).toBe(3);
    expect(clock.alpha).toBeCloseTo(0.5);
    expect(clock.advance(50)).toBe(1);
    expect(counter.ticks).toBe(4);
  });

  it('ignores negative and missing frame times', () => {
    const { clock } = countingClock();
    expect(clock.advance(-100)).toBe(0);
    expect(clock.advance(Number.NaN)).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  it('runs a batch of ticks, stopping early when asked or when paused', () => {
    const { clock, counter } = countingClock();

    expect(clock.run(100, () => counter.ticks === 30)).toBe(30);

    const pausing = new FixedClock({
      step: () => {
        counter.ticks += 1;
        pausing.paused = counter.ticks === 40;
      },
    });
    expect(pausing.run(100)).toBe(10);

    expect(() => new FixedClock({ step: () => {}, maxTicksPerFrame: 0 })).toThrow();
  });
});
