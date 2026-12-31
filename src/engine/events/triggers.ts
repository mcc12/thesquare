import type { Tick } from '../sim/time';
import { matchesPattern, type EventPattern, type EventSystem, type GameEvent } from './events';
import {
  expectBoolean,
  expectFields,
  expectList,
  expectPattern,
  expectText,
  type ConditionSpec,
  type EffectSpec,
  type Fields,
  type RuleContext,
  type RuleRegistry,
  type Validator,
} from './rules';

/** Level data: when this event happens, if these conditions hold, apply these effects. */
export interface TriggerDefinition {
  readonly id: string;
  readonly when: EventPattern;
  readonly if?: readonly ConditionSpec[];
  readonly then: readonly EffectSpec[];
  /** Fire at most once per loop. By default a trigger fires every time. */
  readonly once?: boolean;
}

export interface TriggerFiring {
  readonly tick: Tick;
  readonly trigger: string;
  /** The `seq` of the event that fired it. */
  readonly event: number;
}

/** Checks a trigger from level data. IDs are checked for uniqueness by the caller. */
export function validateTrigger(trigger: Fields, check: Validator): void {
  expectFields(trigger, check, ['id', 'when', 'if', 'then', 'once']);
  expectText(trigger, check, 'id');
  expectPattern(trigger, check, 'when');
  expectList(trigger, check, 'if', { optional: true }).forEach((spec, index) => check.condition(spec, `if[${index}]`));
  expectList(trigger, check, 'then').forEach((spec, index) => check.effect(spec, `then[${index}]`));
  expectBoolean(trigger, check, 'once', { optional: true });
}

/** Runs a level's triggers as events happen, in the order the level lists them. */
export class TriggerSystem<C extends RuleContext> {
  /** Every firing, in order, so "why did that happen?" always has an answer. */
  readonly fired: TriggerFiring[] = [];

  private readonly byType = new Map<string, TriggerDefinition[]>();
  private readonly spent = new Set<string>();

  constructor(
    triggers: readonly TriggerDefinition[],
    events: EventSystem,
    private readonly rules: RuleRegistry<C>,
    private readonly contextFor: (cause: string, event: GameEvent) => C,
  ) {
    const ids = new Set<string>();
    for (const trigger of triggers) {
      if (ids.has(trigger.id)) {
        throw new Error(`Trigger "${trigger.id}" is defined twice`);
      }
      ids.add(trigger.id);
      const sameType = this.byType.get(trigger.when.type) ?? [];
      sameType.push(trigger);
      this.byType.set(trigger.when.type, sameType);
    }
    events.onAny((event) => this.handle(event));
  }

  private handle(event: GameEvent): void {
    for (const trigger of this.byType.get(event.type) ?? []) {
      if (this.spent.has(trigger.id) || !matchesPattern(trigger.when, event)) {
        continue;
      }
      const context = this.contextFor(`trigger ${trigger.id}`, event);
      if (!this.rules.test(trigger.if, context)) {
        continue;
      }
      if (trigger.once) {
        this.spent.add(trigger.id);
      }
      this.fired.push({ tick: event.tick, trigger: trigger.id, event: event.seq });
      this.rules.apply(trigger.then, context);
    }
  }
}
