import { detectiveId } from './detective';
import type { LoopController } from './loop';
import { ticksPerSecond, type Tick, type TimeScale } from './time';

/** How many times faster than real time waiting runs. */
export const waitSpeed = 40;
/** The most ticks one frame runs while waiting, so a slow frame doesn't freeze the page. */
const maxTicksPerFrame = 100;

/**
 * Skips ahead by running every tick, only faster, so it ends up exactly where real time would
 * (technical spec section 5). It ends at the chosen tick, when the loop ends, or when someone
 * speaks to the detective; the caller stops it on player input.
 */
export class Waiting {
  private goal: { readonly tick: Tick; readonly loop: number } | null = null;
  private due = 0;
  /** How much of the event log has been checked for someone addressing the detective. */
  private checked = 0;

  constructor(
    private readonly loop: LoopController,
    private readonly step: () => void,
  ) {}

  get active(): boolean {
    return this.goal !== null;
  }

  start(until: Tick): void {
    const { world } = this.loop;
    // Waiting is done standing still.
    if (world.detective) world.input({ type: 'stop' });
    this.goal = { tick: until, loop: this.loop.loopNumber };
    this.due = 0;
    this.checked = world.events.log.length;
  }

  stop(): void {
    this.goal = null;
  }

  /** Runs this frame's share of ticks. */
  advance(elapsedMs: number): void {
    if (!this.goal || !(elapsedMs > 0)) return;
    this.due = Math.min(this.due + (elapsedMs / 1000) * ticksPerSecond * waitSpeed, maxTicksPerFrame);
    while (this.due >= 1 && this.goal) {
      this.due -= 1;
      this.step();
      if (this.isOver()) this.stop();
    }
  }

  private isOver(): boolean {
    const { tick, loop } = this.goal!;
    const { world } = this.loop;
    if (this.loop.loopNumber !== loop || this.loop.outcome || world.elapsed >= tick) return true;
    const { log } = world.events;
    const addressed = log
      .slice(this.checked)
      .some(({ type, payload }) => type === 'heard' && payload.by === detectiveId && payload.to === detectiveId);
    this.checked = log.length;
    return addressed;
  }
}

/** The next `count` five-minute marks on the clock after `now`, as ticks, none after `limit`. */
export function waitTimes(time: TimeScale, now: Tick, limit: Tick, count = 6): Tick[] {
  const step = 5;
  const clockMinute = time.startMinute + Math.floor(now / time.ticksPerMinute);
  const first = (Math.floor(clockMinute / step) + 1) * step;
  return Array.from({ length: count }, (_, index) => (first + index * step - time.startMinute) * time.ticksPerMinute).filter(
    (tick) => tick <= limit,
  );
}
