import { minutesToTicks, type Tick } from '../sim/time';
import { matchesPattern, type EventPattern, type EventSystem, type GameEvent } from './events';
import {
  expectBoolean,
  expectFields,
  expectList,
  expectNumber,
  expectPattern,
  expectText,
  type ConditionSpec,
  type EffectSpec,
  type Fields,
  type RuleContext,
  type RuleRegistry,
  type Validator,
} from './rules';

/** Level data: effects to apply when something happens, or once something has gone on long enough. */
export type TriggerDefinition = {
  readonly id: string;
  readonly then: readonly EffectSpec[];
  /** Fire at most once per loop. By default a trigger fires every time. */
  readonly once?: boolean;
} & (
  | {
      /** Fires when this event happens, if these conditions hold. */
      readonly when: EventPattern;
      readonly if?: readonly ConditionSpec[];
    }
  | {
      /** Fires once these conditions have held for `forMinutes`, and again only after they stop holding. */
      readonly while: readonly ConditionSpec[];
      readonly forMinutes?: number;
    }
);

type WhenTrigger = Extract<TriggerDefinition, { when: EventPattern }>;
type WhileTrigger = Extract<TriggerDefinition, { while: readonly ConditionSpec[] }>;

export interface TriggerFiring {
  readonly tick: Tick;
  readonly trigger: string;
  /** The `seq` of the event that fired it, if an event did. */
  readonly event?: number;
}

/** Checks a trigger from level data. IDs are checked for uniqueness by the caller. */
export function validateTrigger(trigger: Fields, check: Validator): void {
  expectText(trigger, check, 'id');
  if ((trigger.when === undefined) === (trigger.while === undefined)) {
    check.error('when', 'needs either "when" (an event) or "while" (conditions), not both');
  } else if (trigger.when !== undefined) {
    expectFields(trigger, check, ['id', 'when', 'if', 'then', 'once']);
    expectPattern(trigger, check, 'when');
    expectList(trigger, check, 'if', { optional: true }).forEach((spec, index) => check.condition(spec, `if[${index}]`));
  } else {
    expectFields(trigger, check, ['id', 'while', 'forMinutes', 'then', 'once']);
    expectList(trigger, check, 'while').forEach((spec, index) => check.condition(spec, `while[${index}]`));
    expectNumber(trigger, check, 'forMinutes', { optional: true, min: 0 });
  }
  expectList(trigger, check, 'then').forEach((spec, index) => check.effect(spec, `then[${index}]`));
  expectBoolean(trigger, check, 'once', { optional: true });
}

/**
 * Runs a level's triggers as events happen, and checks its `while` triggers on each `update`, in the
 * order the level lists them.
 */
export class TriggerSystem<C extends RuleContext> {
  /** Every firing, in order, so "why did that happen?" always has an answer. */
  readonly fired: TriggerFiring[] = [];

  private readonly byType = new Map<string, WhenTrigger[]>();
  private readonly standing: WhileTrigger[] = [];
  /** When each standing trigger's conditions started holding, and whether it has fired since. */
  private readonly holding = new Map<string, { readonly since: Tick; fired: boolean }>();
  private readonly spent = new Set<string>();

  constructor(
    triggers: readonly TriggerDefinition[],
    events: EventSystem,
    private readonly rules: RuleRegistry<C>,
    private readonly contextFor: (cause: string, event?: GameEvent) => C,
  ) {
    const ids = new Set<string>();
    for (const trigger of triggers) {
      if (ids.has(trigger.id)) {
        throw new Error(`Trigger "${trigger.id}" is defined twice`);
      }
      ids.add(trigger.id);
      if ('while' in trigger) {
        this.standing.push(trigger);
        continue;
      }
      const sameType = this.byType.get(trigger.when.type) ?? [];
      sameType.push(trigger);
      this.byType.set(trigger.when.type, sameType);
    }
    events.onAny((event) => this.handle(event));
  }

  /** Checks the `while` triggers. Call once a tick, after everyone has moved and looked around. */
  update(tick: Tick): void {
    for (const trigger of this.standing) {
      if (this.spent.has(trigger.id)) continue;
      const context = this.contextFor(`trigger ${trigger.id}`);
      if (!this.rules.test(trigger.while, context)) {
        this.holding.delete(trigger.id);
        continue;
      }
      const held = this.holding.get(trigger.id) ?? { since: tick, fired: false };
      this.holding.set(trigger.id, held);
      if (held.fired || tick - held.since < minutesToTicks(context.time, trigger.forMinutes ?? 0)) continue;
      held.fired = true;
      this.fire(trigger, { tick, trigger: trigger.id }, context);
    }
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
      this.fire(trigger, { tick: event.tick, trigger: trigger.id, event: event.seq }, context);
    }
  }

  private fire(trigger: TriggerDefinition, firing: TriggerFiring, context: C): void {
    if (trigger.once) {
      this.spent.add(trigger.id);
    }
    this.fired.push(firing);
    this.rules.apply(trigger.then, context);
  }
}
