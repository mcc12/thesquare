import { EventSystem, type GameEvent } from '../events/events';
import type { ConditionSpec, EffectSpec, RuleRegistry } from '../events/rules';
import { TriggerSystem } from '../events/triggers';
import { travelTime } from '../loader/resolve';
import type { ResolvedLevel } from '../loader/types';
import { NavGrid } from '../nav/path';
import { NpcSystem } from '../npc/controller';
import { Perception } from '../npc/perception';
import type { NpcRuleContext } from '../npc/types';
import { Detective, detectiveId, type DetectiveIntent } from './detective';
import { FactStore } from './facts';
import { Random } from './random';
import { tickToClock, type Tick } from './time';

/**
 * Everything that changes during one loop, built fresh from level data. A reset builds a new
 * world rather than rewinding this one, so nothing can leak between loops (technical spec section 5).
 */
export class World {
  readonly facts: FactStore;
  readonly events = new EventSystem();
  readonly random: Random;
  readonly npcs: NpcSystem<NpcRuleContext>;
  readonly triggers: TriggerSystem<NpcRuleContext>;
  /** The player's body, on levels with a map. */
  readonly detective?: Detective;
  /** What people see and hear, on levels with a map. */
  readonly perception?: Perception;

  private ticks: Tick = 0;

  constructor(
    readonly level: ResolvedLevel,
    readonly rules: RuleRegistry<NpcRuleContext>,
  ) {
    this.facts = new FactStore(level.facts);
    this.random = Random.fromSeed(level.seed);
    const grid = level.map && new NavGrid(level.map);
    if (grid) {
      this.detective = new Detective(grid, { facts: this.facts, events: this.events });
    }
    const contextFor = (cause: string, event?: GameEvent): NpcRuleContext => this.context(cause, event);
    this.npcs = new NpcSystem({
      npcs: level.npcs,
      events: this.events,
      facts: this.facts,
      rules,
      time: level.time,
      travel: travelTime(level.travel),
      grid,
      others: (id) => (id === detectiveId ? this.detective : undefined),
      contextFor,
    });
    if (grid) {
      this.perception = new Perception({
        grid,
        events: this.events,
        people: [detectiveId, ...this.npcs.ids],
        body: (id) => (id === detectiveId ? this.detective : this.npcs.body(id)),
      });
    }
    this.triggers = new TriggerSystem(level.triggers, this.events, rules, contextFor);
  }

  /** Ticks run so far. The next step runs tick `elapsed`. */
  get elapsed(): Tick {
    return this.ticks;
  }

  /** The time on the block's clocks, such as "23:05". */
  get clock(): string {
    return tickToClock(this.level.time, this.ticks);
  }

  /**
   * Runs one tick: the player's intents and the detective's walk, then events due, NPCs, what
   * everyone now sees, any `while` triggers, and the events all that caused.
   */
  step(): void {
    const tick = this.ticks;
    this.detective?.update();
    this.events.process(tick);
    this.npcs.update(tick);
    this.perception?.update();
    this.triggers.update(tick);
    this.events.process(tick);
    this.ticks = tick + 1;
    this.events.advance(this.ticks);
  }

  /** Queues something the player wants the detective to do, at the start of the next tick. */
  input(intent: DetectiveIntent): void {
    if (!this.detective) {
      throw new Error(`Level "${this.level.id}" has no map, so there is no detective to move`);
    }
    this.detective.queue(intent);
  }

  context(cause: string, event?: GameEvent): NpcRuleContext {
    return {
      tick: this.events.now,
      time: this.level.time,
      facts: this.facts,
      random: this.random,
      cause,
      event,
      emit: (type, payload, delay) => void this.events.emit(type, payload, delay),
      npcs: this.npcs,
      senses: { sees: (by, who) => this.perception?.sees(by, who) ?? false },
    };
  }

  /**
   * Applies effects now, such as the outcome of something the detective did. Between ticks, "now"
   * is the tick about to run, so events they emit happen at the time on the clock.
   */
  apply(effects: readonly EffectSpec[], cause = 'detective'): void {
    this.rules.apply(effects, this.context(cause));
  }

  /** Whether every condition holds now. */
  test(conditions: readonly ConditionSpec[], cause = 'check'): boolean {
    return this.rules.test(conditions, this.context(cause));
  }

  /** Like `test`, but without using up randomness: for what the screen shows, which may ask at any time. */
  peek(conditions: readonly ConditionSpec[], cause = 'check'): boolean {
    return this.rules.test(conditions, { ...this.context(cause), random: Random.fromState(this.random.state()) });
  }
}
