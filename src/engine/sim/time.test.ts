import { describe, expect, it } from 'vitest';

import {
  clockToTick,
  createTimeScale,
  formatClock,
  isClockTime,
  minutesToTicks,
  parseClock,
  secondsToTicks,
  tickToClock,
  ticksToMinutes,
} from './time';

const level1 = createTimeScale('23:00', 100);

describe('game time', () => {
  it('reads and writes 24-hour clock times', () => {
    expect(parseClock('23:05')).toBe(1385);
    expect(parseClock('00:00')).toBe(0);
    expect(formatClock(1385)).toBe('23:05');
    expect(formatClock(1440 + 4)).toBe('00:04');
    for (const bad of ['24:00', '9:05', '23:60', '11:05 PM', '']) {
      expect(isClockTime(bad)).toBe(false);
      expect(() => parseClock(bad)).toThrow(/24-hour clock time/);
    }
  });

  it('rejects a time scale without whole positive ticks per minute', () => {
    expect(() => createTimeScale('23:00', 0)).toThrow(/positive whole number/);
    expect(() => createTimeScale('23:00', 2.5)).toThrow(/positive whole number/);
  });

  it('maps Level 1 clock times to ticks, wrapping past midnight', () => {
    expect(clockToTick(level1, '23:00')).toBe(0);
    expect(clockToTick(level1, '23:56')).toBe(5600);
    expect(clockToTick(level1, '00:00')).toBe(6000);
    expect(clockToTick(level1, '00:04')).toBe(6400);
  });

  it('shows the clock at a tick, to the minute', () => {
    expect(tickToClock(level1, 0)).toBe('23:00');
    expect(tickToClock(level1, 5699)).toBe('23:56');
    expect(tickToClock(level1, 6000)).toBe('00:00');
  });

  it('converts game minutes and real seconds to whole ticks', () => {
    expect(minutesToTicks(level1, 4)).toBe(400);
    expect(minutesToTicks(level1, 0.251)).toBe(25);
    expect(ticksToMinutes(level1, 250)).toBe(2.5);
    // A 10-minute loop is one game hour in Level 1, and 15 real minutes is the proposed hard limit.
    expect(secondsToTicks(10 * 60)).toBe(minutesToTicks(level1, 60));
    expect(secondsToTicks(15 * 60)).toBe(9000);
  });
});
