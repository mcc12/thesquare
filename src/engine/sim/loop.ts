import { matchesPattern, type GameEvent } from '../events/events';
import type { RuleRegistry } from '../events/rules';
import type { FlagValues, ResolvedLevel } from '../loader/types';
import type { NpcRuleContext } from '../npc/types';
import { minutesToTicks, type Tick } from './time';
import { World } from './world';

export interface LoopOutcome {
  /** `resolved` once the crime has resolved, one way or another; `hard-limit` if time ran out first. */
  readonly reason: 'resolved' | 'hard-limit';
  /** The first event matching the level's `loop.endsAfter`. */
  readonly resolution: GameEvent | null;
  /** Ticks the loop ran. */
  readonly endedAt: Tick;
  /** Whether the crime resolved and every win condition held when the loop ended. */
  readonly won: boolean;
  /** The level's exported flags for the next level, when won. */
  readonly flags: FlagValues;
}

/**
 * Runs a level's loops (technical spec section 5). A loop ends an aftermath after the crime
 * resolves, so delaying the criminals delays the end, but never later than the hard limit. Wins
 * are checked on world state when it ends. A reset builds a new world from level data.
 */
export class LoopController {
  private current: World;
  private resolution: GameEvent | null = null;
  private result: LoopOutcome | null = null;
  private count = 1;
  private readonly aftermath: Tick;
  private readonly hardLimit: Tick;

  constructor(
    readonly level: ResolvedLevel,
    readonly rules: RuleRegistry<NpcRuleContext>,
  ) {
    this.aftermath = minutesToTicks(level.time, level.loop.aftermathMinutes);
    this.hardLimit = minutesToTicks(level.time, level.loop.hardLimitMinutes);
    this.current = this.build();
  }

  get world(): World {
    return this.current;
  }

  /** Which loop this is, starting at 1. */
  get loopNumber(): number {
    return this.count;
  }

  /** How the loop ended, or null while it is running. */
  get outcome(): LoopOutcome | null {
    return this.result;
  }

  /** The tick the loop will end at, as things stand. Delaying the crime moves it later. */
  get endsAt(): Tick {
    return this.resolution ? Math.min(this.resolution.tick + this.aftermath, this.hardLimit) : this.hardLimit;
  }

  /** Runs one tick, unless the loop has ended. Returns the outcome once it has. */
  step(): LoopOutcome | null {
    if (!this.result) {
      this.current.step();
      if (this.current.elapsed >= this.endsAt) {
        this.result = this.finish();
      }
    }
    return this.result;
  }

  /** Runs until the loop ends, or for at most `maxTicks`. Returns the outcome if it has ended. */
  run(maxTicks = Infinity): LoopOutcome | null {
    for (let ran = 0; !this.result && ran < maxTicks; ran++) {
      this.step();
    }
    return this.result;
  }

  /** Starts a new loop from level data: the next one, or `number` when loading a save. */
  reset(number = this.count + 1): void {
    this.resolution = null;
    this.result = null;
    this.count = number;
    this.current = this.build();
  }

  private build(): World {
    const world = new World(this.level, this.rules);
    const patterns = this.level.loop.endsAfter;
    world.events.onAny((event) => {
      if (world === this.current && !this.resolution && patterns.some((pattern) => matchesPattern(pattern, event))) {
        this.resolution = event;
      }
    });
    return world;
  }

  private finish(): LoopOutcome {
    const world = this.current;
    const won = this.resolution !== null && world.test(this.level.loop.win, 'loop end');
    const flags = won
      ? Object.fromEntries(Object.entries(this.level.exports).map(([flag, conditions]) => [flag, world.test(conditions, 'loop end')]))
      : {};
    return {
      reason: this.resolution ? 'resolved' : 'hard-limit',
      resolution: this.resolution,
      endedAt: world.elapsed,
      won,
      flags,
    };
  }
}
