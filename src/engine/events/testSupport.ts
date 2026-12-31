import { FactStore, type Facts } from '../sim/facts';
import { Random } from '../sim/random';
import { createTimeScale } from '../sim/time';
import { defineCoreRules } from './coreRules';
import { EventSystem, type GameEvent } from './events';
import { RuleRegistry, type RuleContext, type Validator } from './rules';

/**
 * A small world for testing rules and triggers on their own: one tick per game minute, so
 * durations in minutes equal ticks.
 */
export function ruleHarness(initialFacts: Facts = {}) {
  const facts = new FactStore(initialFacts);
  const events = new EventSystem();
  const random = Random.fromSeed('rules');
  const time = createTimeScale('23:00', 1);
  const rules = defineCoreRules(new RuleRegistry());
  const context = (cause = 'test', event?: GameEvent): RuleContext => ({
    tick: events.now,
    time,
    facts,
    random,
    cause,
    event,
    emit: (type, payload, delay) => void events.emit(type, payload, delay),
  });
  return { facts, events, random, time, rules, context };
}

/** A validator that records errors as `path: message`, knowing the IDs given. */
export function recordingValidator(
  rules: RuleRegistry,
  known: Readonly<Record<string, readonly string[]>> = {},
): { readonly errors: string[]; condition(spec: unknown): void; effect(spec: unknown): void } {
  const errors: string[] = [];
  const at = (path: string): Validator => ({
    error: (param, message) => void errors.push(`${path}${param}: ${message}`),
    condition: (spec, param) => rules.validateCondition(spec, at(`${path}${param}.`)),
    effect: (spec, param) => rules.validateEffect(spec, at(`${path}${param}.`)),
    knows: (kind, id) => known[kind]?.includes(id) ?? false,
  });
  return {
    errors,
    condition: (spec) => rules.validateCondition(spec, at('')),
    effect: (spec) => rules.validateEffect(spec, at('')),
  };
}
