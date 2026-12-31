import { describe, expect, it } from 'vitest';

import { EventSystem, matchesPattern, type GameEvent } from './events';

const types = (events: readonly GameEvent[]): string[] => events.map((event) => event.type);

describe('EventSystem', () => {
  it('runs events in tick order, then in the order they were emitted', () => {
    const events = new EventSystem();
    events.emit('late', {}, 5);
    events.emit('soon-1', {}, 2);
    events.emit('soon-2', {}, 2);
    events.emit('now');

    events.process(10);

    expect(types(events.log)).toEqual(['now', 'soon-1', 'soon-2', 'late']);
    expect(events.log.map((event) => event.tick)).toEqual([0, 2, 2, 5]);
  });

  it('runs events emitted while handling in the same tick, unless delayed', () => {
    const events = new EventSystem();
    events.on('swap', () => {
      events.emit('noticed');
      events.emit('explosion', {}, 3);
    });
    events.emit('swap', {}, 1);

    events.process(1);
    expect(types(events.log)).toEqual(['swap', 'noticed']);
    expect(types(events.pending())).toEqual(['explosion']);

    events.process(4);
    expect(events.log.at(-1)).toMatchObject({ type: 'explosion', tick: 4 });
  });

  it('leaves future events queued until their tick', () => {
    const events = new EventSystem();
    events.emit('a', {}, 3);

    expect(events.process(2)).toBe(0);
    expect(events.process(3)).toBe(1);
  });

  it('moves to the next tick between ticks, so events emitted then belong to it', () => {
    const events = new EventSystem();
    events.emit('due', {}, 1);
    events.process(0);
    events.advance(1);
    events.emit('between');

    expect(events.now).toBe(1);
    expect(events.pending().map((event) => [event.type, event.tick])).toEqual([
      ['due', 1],
      ['between', 1],
    ]);
    expect(() => events.advance(3)).toThrow(/events at tick 1 are waiting/);
    expect(() => events.advance(0)).toThrow(/Cannot go back/);
  });

  it('matches handlers by type and payload values', () => {
    const events = new EventSystem();
    const heard: string[] = [];
    const pattern = { type: 'task-done', where: { npc: 'lou' } };
    events.on(pattern, (event) => heard.push(`lou ${event.payload.task}`));
    const stop = events.onAny((event) => heard.push(`any ${event.type}`));
    events.emit('task-done', { npc: 'lou', task: 'swap' });
    events.emit('task-done', { npc: 'eddie', task: 'deliver' });

    events.process(0);
    stop();
    events.emit('task-done', { npc: 'lou', task: 'call' });
    events.process(0);

    expect(heard).toEqual(['lou swap', 'any task-done', 'any task-done', 'lou call']);
    expect(matchesPattern({ type: 'task-done' }, events.log[0])).toBe(true);
    expect(matchesPattern({ type: 'task-done', where: { task: 'call' } }, events.log[0])).toBe(false);
  });

  it('stops a trigger that keeps causing itself', () => {
    const events = new EventSystem(50);
    events.on('echo', () => events.emit('echo'));
    events.emit('echo');

    expect(() => events.process(0)).toThrow(/More than 50 events in tick 0/);
  });

  it('counts the runaway limit per tick, not per call', () => {
    const events = new EventSystem(2);
    for (let tick = 1; tick <= 5; tick++) {
      events.emit('a', {}, tick);
      events.emit('b', {}, tick);
    }

    expect(events.process(5)).toBe(10);
  });

  it('rejects going back in time, bad delays and bad payloads', () => {
    const events = new EventSystem();
    events.process(5);

    expect(() => events.process(4)).toThrow(/after tick 5/);
    expect(() => events.emit('x', {}, -1)).toThrow(/delay/);
    expect(() => events.emit('x', {}, 0.5)).toThrow(/delay/);
    expect(() => events.emit('x', { when: Number.POSITIVE_INFINITY })).toThrow(/invalid value/);
    expect(() => events.emit('')).toThrow(/needs a type/);
  });

  it('freezes events so a handler cannot rewrite history', () => {
    const events = new EventSystem();
    const payload = { npc: 'lou' };
    const event = events.emit('seen', payload);
    payload.npc = 'eddie';

    expect(event.payload.npc).toBe('lou');
    expect(Object.isFrozen(event) && Object.isFrozen(event.payload)).toBe(true);
  });
});
