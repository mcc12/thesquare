import { describe, expect, it } from 'vitest';

import { TapTracker } from './gestures';

describe('telling taps from drags', () => {
  it('counts a press that barely moves as a tap where it began', () => {
    const taps = new TapTracker();
    taps.down(1, 100, 100, 'touch');
    taps.move(1, 108, 100);

    expect(taps.up(1, 109, 101)).toEqual({ x: 100, y: 100 });
  });

  it('counts a press that wanders off as a drag, even if it comes back', () => {
    const taps = new TapTracker();
    taps.down(1, 100, 100, 'mouse');
    taps.move(1, 140, 100);

    expect(taps.up(1, 100, 100)).toBeNull();
  });

  it('allows a finger more wobble than a mouse', () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 'mouse');
    expect(taps.up(1, 9, 0)).toBeNull();
    taps.down(2, 0, 0, 'touch');
    expect(taps.up(2, 9, 0)).not.toBeNull();
  });

  it('takes neither finger of a pinch as a tap, then recovers', () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 'touch');
    taps.down(2, 50, 0, 'touch');

    expect(taps.up(2, 50, 0)).toBeNull();
    expect(taps.up(1, 0, 0)).toBeNull();
    taps.down(3, 0, 0, 'touch');
    expect(taps.up(3, 0, 0)).not.toBeNull();
  });
});
