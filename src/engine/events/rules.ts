import type { FactStore } from '../sim/facts';
import { isFactValue } from '../sim/facts';
import type { Random } from '../sim/random';
import type { Tick, TimeScale } from '../sim/time';
import type { EventPayload, GameEvent } from './events';

/**
 * A condition or effect written in level data, such as `{ type: 'fact', key: 'sal.alive', equals: true }`.
 * `type` names a rule registered in code; the other fields are its parameters.
 */
export interface RuleSpec {
  readonly type: string;
  readonly [param: string]: unknown;
}
export type ConditionSpec = RuleSpec;
export type EffectSpec = RuleSpec;

/** What a rule can see and do. Engine systems extend this with their own services. */
export interface RuleContext {
  readonly tick: Tick;
  readonly time: TimeScale;
  readonly facts: FactStore;
  readonly random: Random;
  /** Why this is happening, for tracing: a trigger, a task or the detective. */
  readonly cause: string;
  /** The event that fired the current trigger, if any. */
  readonly event?: GameEvent;
  emit(type: string, payload?: EventPayload, delay?: Tick): void;
}

/** Collects authoring errors while a level is validated. */
export interface Validator {
  /** Reports a problem with one parameter, such as `key`. */
  error(param: string, message: string): void;
  /** Validates a nested condition, such as the parts of `all`. */
  condition(spec: unknown, param: string): void;
  /** Validates a nested effect. */
  effect(spec: unknown, param: string): void;
  /**
   * Whether the level defines an ID of a kind: `npc`, `place` or `flag`, or `task` as
   * `<npc>/<task>`. Engine systems may add kinds.
   */
  knows(kind: string, id: string): boolean;
}

export interface ConditionDefinition<C extends RuleContext> {
  test(spec: ConditionSpec, context: C, rules: RuleRegistry<C>): boolean;
  validate?(spec: ConditionSpec, check: Validator): void;
}

export interface EffectDefinition<C extends RuleContext> {
  apply(spec: EffectSpec, context: C, rules: RuleRegistry<C>): void;
  validate?(spec: EffectSpec, check: Validator): void;
}

/**
 * Conditions and effects by name. Level data refers to them by `type`, and a story needing
 * something new registers it here rather than editing the engine (technical spec section 4.1).
 */
export class RuleRegistry<C extends RuleContext = RuleContext> {
  private readonly conditions = new Map<string, ConditionDefinition<C>>();
  private readonly effects = new Map<string, EffectDefinition<C>>();

  defineCondition(type: string, definition: ConditionDefinition<C>): this {
    if (this.conditions.has(type)) {
      throw new Error(`Condition "${type}" is already defined`);
    }
    this.conditions.set(type, definition);
    return this;
  }

  defineEffect(type: string, definition: EffectDefinition<C>): this {
    if (this.effects.has(type)) {
      throw new Error(`Effect "${type}" is already defined`);
    }
    this.effects.set(type, definition);
    return this;
  }

  hasCondition(type: string): boolean {
    return this.conditions.has(type);
  }

  hasEffect(type: string): boolean {
    return this.effects.has(type);
  }

  /** Whether every condition holds. An empty list always holds. */
  test(conditions: readonly ConditionSpec[] | undefined, context: C): boolean {
    return (conditions ?? []).every((spec) => this.lookup(this.conditions, 'condition', spec).test(spec, context, this));
  }

  /** Applies effects in order. */
  apply(effects: readonly EffectSpec[] | undefined, context: C): void {
    for (const spec of effects ?? []) {
      this.lookup(this.effects, 'effect', spec).apply(spec, context, this);
    }
  }

  validateCondition(spec: unknown, check: Validator): void {
    this.validate(this.conditions, 'condition', spec, check);
  }

  validateEffect(spec: unknown, check: Validator): void {
    this.validate(this.effects, 'effect', spec, check);
  }

  private lookup<D>(definitions: Map<string, D>, kind: string, spec: RuleSpec): D {
    const definition = definitions.get(spec.type);
    if (!definition) {
      throw new Error(`Unknown ${kind} "${spec.type}"`);
    }
    return definition;
  }

  private validate(
    definitions: Map<string, ConditionDefinition<C> | EffectDefinition<C>>,
    kind: string,
    spec: unknown,
    check: Validator,
  ): void {
    if (!isRuleSpec(spec)) {
      check.error('type', `each ${kind} needs a "type"`);
      return;
    }
    const definition = definitions.get(spec.type);
    if (!definition) {
      check.error('type', `unknown ${kind} "${spec.type}"`);
      return;
    }
    definition.validate?.(spec, check);
  }
}

function isRuleSpec(value: unknown): value is RuleSpec {
  return typeof value === 'object' && value !== null && typeof (value as RuleSpec).type === 'string';
}

// Parameter checks for rule definitions, so authoring errors name the parameter at fault.

interface ParamOptions {
  readonly optional?: boolean;
}

/** Checks a text parameter. With `kind`, it must also name something the level defines. */
export function expectText(spec: RuleSpec, check: Validator, param: string, options: ParamOptions & { kind?: string } = {}): void {
  const value = spec[param];
  if (value === undefined && options.optional) return;
  if (typeof value !== 'string' || value === '') {
    check.error(param, 'must be text');
  } else if (options.kind && !check.knows(options.kind, value)) {
    check.error(param, `no ${options.kind} "${value}"`);
  }
}

export function expectNumber(spec: RuleSpec, check: Validator, param: string, options: ParamOptions & { min?: number; max?: number } = {}): void {
  const value = spec[param];
  if (value === undefined && options.optional) return;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    check.error(param, 'must be a number');
  } else if ((options.min !== undefined && value < options.min) || (options.max !== undefined && value > options.max)) {
    check.error(param, `must be from ${options.min ?? '-∞'} to ${options.max ?? '∞'}`);
  }
}

export function expectFactValue(spec: RuleSpec, check: Validator, param: string, options: ParamOptions = {}): void {
  const value = spec[param];
  if (value === undefined && options.optional) return;
  if (!isFactValue(value)) {
    check.error(param, 'must be text, a finite number, true, false or null');
  }
}

/** Checks a payload of event values. */
export function expectPayload(spec: RuleSpec, check: Validator, param: string, options: ParamOptions = {}): void {
  const value = spec[param];
  if (value === undefined && options.optional) return;
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !Object.values(value).every(isFactValue)) {
    check.error(param, 'must be an object of text, numbers, true, false or null');
  }
}

/** Checks a list parameter, returning its items for further checks. */
export function expectList(spec: RuleSpec, check: Validator, param: string, options: ParamOptions = {}): readonly unknown[] {
  const value = spec[param];
  if (value === undefined && options.optional) return [];
  if (!Array.isArray(value)) {
    check.error(param, 'must be a list');
    return [];
  }
  return value;
}
