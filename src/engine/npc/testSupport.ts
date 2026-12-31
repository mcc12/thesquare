import { defineCoreRules } from '../events/coreRules';
import { EventSystem, type GameEvent } from '../events/events';
import { RuleRegistry } from '../events/rules';
import { TriggerSystem, type TriggerDefinition } from '../events/triggers';
import type { NavGrid } from '../nav/path';
import { FactStore, type Facts } from '../sim/facts';
import { Random } from '../sim/random';
import { createTimeScale, type Tick } from '../sim/time';
import { NpcSystem } from './controller';
import { defineNpcRules } from './npcRules';
import type { Body } from './perception';
import type { NpcDefinition, NpcRuleContext, TravelTime } from './types';

export interface NpcHarnessOptions {
  readonly facts?: Facts;
  readonly triggers?: readonly TriggerDefinition[];
  /** Defaults to 2 minutes between any two places. */
  readonly travel?: TravelTime;
  /** With a map, NPCs walk it, at 0.2 m a tick. */
  readonly grid?: NavGrid;
  /** Defaults to nobody seeing anyone. */
  readonly sees?: (by: string, who: string) => boolean;
  /** Where the detective is, if the NPCs may approach them. */
  readonly others?: (id: string) => Body | undefined;
}

/**
 * NPCs with events, facts and triggers, at one tick per game minute so durations in minutes equal
 * ticks. `runTo(tick)` steps the world in the same order as the game.
 */
export function npcHarness(npcs: readonly NpcDefinition[], options: NpcHarnessOptions = {}) {
  const facts = new FactStore(options.facts);
  const events = new EventSystem();
  const random = Random.fromSeed('npcs');
  const time = createTimeScale('23:00', 1);
  const rules = defineNpcRules(defineCoreRules(new RuleRegistry<NpcRuleContext>()));
  const contextFor = (cause: string, event?: GameEvent): NpcRuleContext => ({
    tick: events.now,
    time,
    facts,
    random,
    cause,
    event,
    emit: (type, payload, delay) => void events.emit(type, payload, delay),
    npcs: system,
    senses: { sees: options.sees ?? (() => false) },
  });
  const system: NpcSystem<NpcRuleContext> = new NpcSystem({
    npcs,
    events,
    facts,
    rules,
    time,
    travel: options.travel ?? (() => 2),
    grid: options.grid,
    others: options.others,
    contextFor,
  });
  const triggers = new TriggerSystem(options.triggers ?? [], events, rules, contextFor);

  let next: Tick = 0;
  const runTo = (last: Tick): void => {
    for (; next <= last; next++) {
      events.process(next);
      system.update(next);
      triggers.update(next);
      events.process(next);
    }
  };
  /** The log as `tick type key=value…`, skipping event types not listed when `only` is given. */
  const timeline = (only?: readonly string[]): string[] =>
    events.log
      .filter((event) => !only || only.includes(event.type))
      .map((event) =>
        [event.tick, event.type, ...Object.entries(event.payload).map(([key, value]) => `${key}=${value}`)].join(' '),
      );
  return { facts, events, rules, system, triggers, runTo, timeline };
}
