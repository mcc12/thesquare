import type { FactValue } from '../sim/facts';
import { minutesToTicks } from '../sim/time';
import type { EventPayload } from './events';
import {
  expectFactValue,
  expectList,
  expectNumber,
  expectPayload,
  expectText,
  type ConditionSpec,
  type RuleContext,
  type RuleRegistry,
} from './rules';

const comparisons = ['equals', 'notEquals', 'atLeast', 'atMost'] as const;

/** Emitted by the `learn` effect, with `clue`; the notebook records it. */
export const clueLearned = 'clue-learned';

/** Emitted by the `give-item` effect, with `item`. */
export const itemGained = 'item-gained';

/** The fact that says whether the detective holds an item. Items live in the world, so a reset loses them. */
export const itemFact = (item: string): string => `item.${item}`;

/**
 * Adds the rules every level can use:
 * - conditions `fact`, `all`, `any`, `not`, `chance` and `has-item {item}`
 * - effects `set-fact`, `add-to-fact`, `emit`, `learn {clue}`, which adds a clue to the notebook,
 *   and `give-item {item}`, which puts an item in the detective's pockets for the rest of the loop
 */
export function defineCoreRules<C extends RuleContext>(rules: RuleRegistry<C>): RuleRegistry<C> {
  rules.defineCondition('fact', {
    params: ['key', ...comparisons],
    // A missing fact counts as null.
    test(spec, { facts }) {
      const value = facts.get(spec.key as string) ?? null;
      const atLeast = spec.atLeast as number | undefined;
      const atMost = spec.atMost as number | undefined;
      return (
        (spec.equals === undefined || value === spec.equals) &&
        (spec.notEquals === undefined || value !== spec.notEquals) &&
        (atLeast === undefined || (typeof value === 'number' && value >= atLeast)) &&
        (atMost === undefined || (typeof value === 'number' && value <= atMost))
      );
    },
    validate(spec, check) {
      expectText(spec, check, 'key');
      if (comparisons.every((param) => spec[param] === undefined)) {
        check.error('key', 'needs equals, notEquals, atLeast or atMost');
      }
      expectFactValue(spec, check, 'equals', { optional: true });
      expectFactValue(spec, check, 'notEquals', { optional: true });
      expectNumber(spec, check, 'atLeast', { optional: true });
      expectNumber(spec, check, 'atMost', { optional: true });
    },
  });

  rules.defineCondition('all', {
    params: ['conditions'],
    test: (spec, context, registry) => registry.test(spec.conditions as ConditionSpec[], context),
    validate: (spec, check) =>
      expectList(spec, check, 'conditions').forEach((item, index) => check.condition(item, `conditions[${index}]`)),
  });

  rules.defineCondition('any', {
    params: ['conditions'],
    test: (spec, context, registry) =>
      (spec.conditions as ConditionSpec[]).some((condition) => registry.test([condition], context)),
    validate: (spec, check) =>
      expectList(spec, check, 'conditions').forEach((item, index) => check.condition(item, `conditions[${index}]`)),
  });

  rules.defineCondition('not', {
    params: ['condition'],
    test: (spec, context, registry) => !registry.test([spec.condition as ConditionSpec], context),
    validate: (spec, check) => check.condition(spec.condition, 'condition'),
  });

  rules.defineCondition('chance', {
    params: ['probability'],
    test: (spec, { random }) => random.chance(spec.probability as number),
    validate: (spec, check) => expectNumber(spec, check, 'probability', { min: 0, max: 1 }),
  });

  rules.defineEffect('set-fact', {
    params: ['key', 'value'],
    apply: (spec, { facts }) => void facts.set(spec.key as string, spec.value as FactValue),
    validate(spec, check) {
      expectText(spec, check, 'key');
      expectFactValue(spec, check, 'value');
    },
  });

  rules.defineEffect('add-to-fact', {
    params: ['key', 'amount'],
    // A missing fact counts as 0.
    apply(spec, { facts }) {
      const key = spec.key as string;
      const current = facts.get(key) ?? 0;
      if (typeof current !== 'number') {
        throw new Error(`Cannot add to fact "${key}" because it is not a number`);
      }
      facts.set(key, current + (spec.amount as number));
    },
    validate(spec, check) {
      expectText(spec, check, 'key');
      expectNumber(spec, check, 'amount');
    },
  });

  rules.defineEffect('emit', {
    params: ['event', 'payload', 'afterMinutes'],
    apply(spec, context) {
      const delay = minutesToTicks(context.time, (spec.afterMinutes as number | undefined) ?? 0);
      context.emit(spec.event as string, (spec.payload as EventPayload | undefined) ?? {}, delay);
    },
    validate(spec, check) {
      expectText(spec, check, 'event');
      expectPayload(spec, check, 'payload', { optional: true });
      expectNumber(spec, check, 'afterMinutes', { optional: true, min: 0 });
    },
  });

  rules.defineEffect('learn', {
    params: ['clue'],
    apply: (spec, context) => context.emit(clueLearned, { clue: spec.clue as string }),
    validate: (spec, check) => expectText(spec, check, 'clue', { kind: 'clue' }),
  });

  rules.defineCondition('has-item', {
    params: ['item'],
    test: (spec, { facts }) => facts.get(itemFact(spec.item as string)) === true,
    validate: (spec, check) => expectText(spec, check, 'item', { kind: 'item' }),
  });

  rules.defineEffect('give-item', {
    params: ['item'],
    apply(spec, context) {
      const item = spec.item as string;
      if (context.facts.get(itemFact(item)) === true) return;
      context.facts.set(itemFact(item), true);
      context.emit(itemGained, { item });
    },
    validate: (spec, check) => expectText(spec, check, 'item', { kind: 'item' }),
  });

  return rules;
}
