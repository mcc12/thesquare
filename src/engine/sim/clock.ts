import { ticksPerSecond as defaultTicksPerSecond } from './time';

/** Frame times rarely sum exactly, so time this close to a whole tick counts as one. */
const roundingMs = 1e-6;

export interface FixedClockOptions {
  /** Runs one simulation tick. */
  readonly step: () => void;
  readonly ticksPerSecond?: number;
  /**
   * The most ticks one frame may run. After a long stall the simulation drops the backlog and
   * slows down for a moment, rather than freezing the page to catch up.
   */
  readonly maxTicksPerFrame?: number;
}

/**
 * Runs the simulation at a fixed rate, whatever the frame rate. The caller passes in real
 * elapsed time, so the simulation never reads the wall clock itself.
 */
export class FixedClock {
  /** While paused (in dialogue, for example), no ticks run and elapsed time is ignored. */
  paused = false;

  private readonly step: () => void;
  private readonly tickMs: number;
  private readonly maxTicksPerFrame: number;
  private accumulatedMs = 0;

  constructor({ step, ticksPerSecond = defaultTicksPerSecond, maxTicksPerFrame = 5 }: FixedClockOptions) {
    if (!(ticksPerSecond > 0) || !Number.isInteger(maxTicksPerFrame) || maxTicksPerFrame < 1) {
      throw new Error('A clock needs a positive tick rate and at least one tick per frame');
    }
    this.step = step;
    this.tickMs = 1000 / ticksPerSecond;
    this.maxTicksPerFrame = maxTicksPerFrame;
  }

  /** How far the next tick has come, from 0 to 1, so the renderer can interpolate between ticks. */
  get alpha(): number {
    return this.accumulatedMs / this.tickMs;
  }

  /** Adds a frame's real elapsed time and runs the ticks now due. Returns how many ran. */
  advance(elapsedMs: number): number {
    if (this.paused || !(elapsedMs > 0)) {
      return 0;
    }
    this.accumulatedMs += elapsedMs;
    let ran = 0;
    while (this.accumulatedMs + roundingMs >= this.tickMs && ran < this.maxTicksPerFrame && !this.paused) {
      this.accumulatedMs = Math.max(0, this.accumulatedMs - this.tickMs);
      this.step();
      ran += 1;
    }
    if (this.accumulatedMs + roundingMs >= this.tickMs) {
      this.accumulatedMs %= this.tickMs;
    }
    return ran;
  }

  /**
   * Runs up to `count` ticks at once, for tests and the wait control. Stops early when paused
   * or when `until` returns true after a tick. Returns how many ran.
   */
  run(count: number, until?: () => boolean): number {
    let ran = 0;
    while (ran < count && !this.paused) {
      this.step();
      ran += 1;
      if (until?.()) {
        break;
      }
    }
    return ran;
  }
}
