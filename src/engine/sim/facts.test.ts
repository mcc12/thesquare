import { describe, expect, it } from 'vitest';

import { FactStore, type FactChange } from './facts';

describe('FactStore', () => {
  it('starts from initial facts and reads them back', () => {
    const facts = new FactStore({ 'sal.alive': true, 'doyle.suspicion': 0 });

    expect(facts.get('sal.alive')).toBe(true);
    expect(facts.get('doyle.suspicion')).toBe(0);
    expect(facts.get('lou.place')).toBeUndefined();
    expect(facts.has('lou.place')).toBe(false);
  });

  it('tells listeners about real changes only, in subscription order', () => {
    const facts = new FactStore({ 'barrel-3.place': 'truck' });
    const heard: string[] = [];
    facts.onChange((change) => heard.push(`first ${change.key}=${change.value}`));
    const stop = facts.onChange((change) => heard.push(`second ${change.key}=${change.value}`));

    expect(facts.set('barrel-3.place', 'truck')).toBe(false);
    expect(facts.set('barrel-3.place', 'cellar')).toBe(true);
    stop();
    facts.set('barrel-3.place', 'lot');

    expect(heard).toEqual(['first barrel-3.place=cellar', 'second barrel-3.place=cellar', 'first barrel-3.place=lot']);
  });

  it('reports the previous value, which is undefined for a new fact', () => {
    const facts = new FactStore();
    const changes: FactChange[] = [];
    facts.onChange((change) => changes.push(change));

    facts.set('lou.place', null);
    facts.set('lou.place', 'alley');

    expect(changes).toEqual([
      { key: 'lou.place', previous: undefined, value: null },
      { key: 'lou.place', previous: null, value: 'alley' },
    ]);
  });

  it('lets a listener change other facts', () => {
    const facts = new FactStore({ 'bomb.armed': false, 'crowd.safe': true });
    facts.onChange(({ key, value }) => {
      if (key === 'bomb.armed' && value === true) {
        facts.set('crowd.safe', false);
      }
    });

    facts.set('bomb.armed', true);

    expect(facts.get('crowd.safe')).toBe(false);
  });

  it('rejects values that would break saving or comparing runs', () => {
    const facts = new FactStore();

    expect(() => facts.set('', 1)).toThrow(/needs a name/);
    expect(() => facts.set('x', Number.NaN)).toThrow(/finite number/);
    expect(() => facts.set('x', undefined as never)).toThrow();
    expect(() => new FactStore({ y: { nested: true } as never })).toThrow();
  });

  it('snapshots every fact sorted by key', () => {
    const facts = new FactStore({ zed: 1, alpha: 'a' });
    facts.set('mid', null);

    expect(Object.keys(facts.snapshot())).toEqual(['alpha', 'mid', 'zed']);
  });
});
