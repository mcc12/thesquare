import { describe, expect, it } from 'vitest';

import { ruleHarness } from './testSupport';
import { TriggerSystem, type TriggerDefinition } from './triggers';

function triggerHarness(triggers: readonly TriggerDefinition[], facts = {}) {
  const harness = ruleHarness(facts);
  const system = new TriggerSystem(triggers, harness.events, harness.rules, harness.context);
  return { ...harness, system };
}

describe('TriggerSystem', () => {
  it('applies effects when the event matches and the conditions hold', () => {
    const { events, facts, system } = triggerHarness(
      [
        {
          id: 'bomb-goes-off',
          when: { type: 'timer', where: { name: 'bomb' } },
          if: [{ type: 'fact', key: 'bomb.armed', equals: true }],
          then: [{ type: 'set-fact', key: 'speakeasy.destroyed', value: true }],
        },
      ],
      { 'bomb.armed': false },
    );

    events.emit('timer', { name: 'bomb' });
    events.emit('timer', { name: 'kettle' });
    events.process(0);
    expect(facts.get('speakeasy.destroyed')).toBeUndefined();

    facts.set('bomb.armed', true);
    events.emit('timer', { name: 'bomb' }, 2);
    events.process(2);
    expect(facts.get('speakeasy.destroyed')).toBe(true);
    expect(system.fired).toEqual([{ tick: 2, trigger: 'bomb-goes-off', event: 2 }]);
  });

  it('fires a once-only trigger a single time', () => {
    const { events, facts } = triggerHarness([
      { id: 'first-sighting', once: true, when: { type: 'seen' }, then: [{ type: 'add-to-fact', key: 'sightings', amount: 1 }] },
    ]);

    events.emit('seen');
    events.emit('seen');
    events.process(0);

    expect(facts.get('sightings')).toBe(1);
  });

  it('chains triggers in list order, with timers set in game minutes', () => {
    const { events, system } = triggerHarness([
      {
        id: 'plant',
        when: { type: 'swap' },
        then: [
          { type: 'set-fact', key: 'bomb.armed', value: true },
          { type: 'emit', event: 'explosion', afterMinutes: 42 },
        ],
      },
      { id: 'notice', when: { type: 'swap' }, then: [{ type: 'emit', event: 'dog-barks' }] },
      { id: 'blast', when: { type: 'explosion' }, if: [{ type: 'fact', key: 'bomb.armed', equals: true }], then: [] },
    ]);

    events.emit('swap', {}, 14);
    events.process(100);

    expect(events.log.map((event) => `${event.tick} ${event.type}`)).toEqual(['14 swap', '14 dog-barks', '56 explosion']);
    expect(system.fired.map((firing) => firing.trigger)).toEqual(['plant', 'notice', 'blast']);
  });

  it('fires a `while` trigger once its conditions have held long enough, and again after a break', () => {
    const { facts, system } = triggerHarness(
      [
        {
          id: 'loitering',
          while: [{ type: 'fact', key: 'lurking', equals: true }],
          forMinutes: 3,
          then: [{ type: 'add-to-fact', key: 'warnings', amount: 1 }],
        },
      ],
      { lurking: true },
    );
    const lurking = [1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1];
    const warnings = lurking.map((value, tick) => {
      facts.set('lurking', value === 1);
      system.update(tick);
      return facts.get('warnings') ?? 0;
    });

    expect(warnings).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  });

  it('refuses two triggers with the same ID', () => {
    const trigger = { id: 'x', when: { type: 'a' }, then: [] };
    expect(() => triggerHarness([trigger, trigger])).toThrow(/defined twice/);
  });
});
