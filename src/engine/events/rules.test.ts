import { describe, expect, it } from 'vitest';

import { RuleRegistry } from './rules';
import { recordingValidator, ruleHarness } from './testSupport';

describe('core conditions', () => {
  it('compares facts, treating a missing fact as null', () => {
    const { rules, context } = ruleHarness({ 'sal.alive': true, 'doyle.suspicion': 2 });
    const holds = (spec: Record<string, unknown>) => rules.test([{ type: 'fact', ...spec }], context());

    expect(holds({ key: 'sal.alive', equals: true })).toBe(true);
    expect(holds({ key: 'sal.alive', notEquals: true })).toBe(false);
    expect(holds({ key: 'doyle.suspicion', atLeast: 2, atMost: 3 })).toBe(true);
    expect(holds({ key: 'doyle.suspicion', atLeast: 3 })).toBe(false);
    expect(holds({ key: 'lou.place', equals: null })).toBe(true);
    expect(holds({ key: 'lou.place', atMost: 5 })).toBe(false);
  });

  it('combines conditions with all, any and not', () => {
    const { rules, context } = ruleHarness({ a: true, b: false });
    const a = { type: 'fact', key: 'a', equals: true };
    const b = { type: 'fact', key: 'b', equals: true };

    expect(rules.test([{ type: 'all', conditions: [a, b] }], context())).toBe(false);
    expect(rules.test([{ type: 'any', conditions: [a, b] }], context())).toBe(true);
    expect(rules.test([{ type: 'not', condition: b }], context())).toBe(true);
    expect(rules.test([], context())).toBe(true);
    expect(rules.test([{ type: 'chance', probability: 1 }], context())).toBe(true);
  });
});

describe('core effects', () => {
  it('sets and adds to facts, treating a missing number as 0', () => {
    const { rules, facts, context } = ruleHarness({ name: 'Lou' });

    rules.apply(
      [
        { type: 'set-fact', key: 'bomb.armed', value: true },
        { type: 'add-to-fact', key: 'doyle.suspicion', amount: 2 },
        { type: 'add-to-fact', key: 'doyle.suspicion', amount: -1 },
      ],
      context(),
    );

    expect(facts.snapshot()).toEqual({ 'bomb.armed': true, 'doyle.suspicion': 1, name: 'Lou' });
    expect(() => rules.apply([{ type: 'add-to-fact', key: 'name', amount: 1 }], context())).toThrow(/not a number/);
  });

  it('gives an item once, and only its holder has it', () => {
    const { rules, events, context } = ruleHarness();
    const hasDiary = () => rules.test([{ type: 'has-item', item: 'diary' }], context());
    const before = hasDiary();

    rules.apply([{ type: 'give-item', item: 'diary' }, { type: 'give-item', item: 'diary' }], context());

    expect([before, hasDiary()]).toEqual([false, true]);
    expect(events.pending().map((event) => [event.type, event.payload])).toEqual([['item-gained', { item: 'diary' }]]);
  });

  it('emits events after a delay in game minutes', () => {
    const { rules, events, context } = ruleHarness();

    rules.apply([{ type: 'emit', event: 'explosion', payload: { place: 'cellar' }, afterMinutes: 42 }], context());

    expect(events.pending()).toMatchObject([{ type: 'explosion', tick: 42, payload: { place: 'cellar' } }]);
  });
});

describe('RuleRegistry', () => {
  it('refuses to define a rule twice and fails loudly on unknown rules', () => {
    const { rules, context } = ruleHarness();

    expect(() => rules.defineEffect('emit', { apply: () => {} })).toThrow(/already defined/);
    expect(() => rules.test([{ type: 'psychic' }], context())).toThrow(/Unknown condition "psychic"/);
    expect(() => rules.apply([{ type: 'teleport' }], context())).toThrow(/Unknown effect "teleport"/);
  });

  it('lets a story register its own rules', () => {
    const rules = new RuleRegistry().defineCondition('always', { test: () => true });
    expect(rules.hasCondition('always')).toBe(true);
    expect(rules.hasEffect('always')).toBe(false);
  });

  it('reports authoring errors by parameter, including inside nested conditions', () => {
    const { rules } = ruleHarness();
    const check = recordingValidator(rules);

    check.condition({ type: 'fact', key: 'x' });
    check.condition({ type: 'all', conditions: [{ type: 'fact', key: 3, equals: true }, { kind: 'fact' }] });
    check.condition({ type: 'not', condition: { type: 'telepathy' } });
    check.condition({ type: 'chance', probability: 2 });
    check.effect({ type: 'emit', event: 'x', payload: { nested: {} }, afterMinutes: -1 });
    check.effect({ type: 'set-fact', key: 'x', value: undefined });
    check.effect('set-fact');
    check.effect({ type: 'emit', event: 'x', afterMinute: 3 });

    expect(check.errors).toEqual([
      'key: needs equals, notEquals, atLeast or atMost',
      'conditions[0].key: must be text',
      'conditions[1].type: each condition needs a "type"',
      'condition.type: unknown condition "telepathy"',
      'probability: must be from 0 to 1',
      'payload: must be an object of text, numbers, true, false or null',
      'afterMinutes: must be from 0 to ∞',
      'value: must be text, a finite number, true, false or null',
      'type: each effect needs a "type"',
      'afterMinute: unknown field; expected type, event, payload or afterMinutes',
    ]);
  });
});
