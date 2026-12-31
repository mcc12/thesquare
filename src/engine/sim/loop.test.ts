import { describe, expect, it } from 'vitest';

import { createRuleRegistry, defineLevel, loadLevelOrThrow } from '../loader/load';
import type { LevelDefinition } from '../loader/types';
import { LoopController } from './loop';
import { World } from './world';

const rules = createRuleRegistry();

/**
 * At 23:05 the bomber walks to the cellar (1 minute) and spends 2 minutes arming the device. Its
 * fuse burns for 10 minutes. At 10 ticks per minute it explodes at tick 180 unless defused.
 */
const bombLevel = (loop: Partial<LevelDefinition['loop']> = {}) =>
  loadLevelOrThrow(
    defineLevel({
      id: 'bomb',
      seed: 'bomb',
      time: { start: '23:00', ticksPerMinute: 10 },
      loop: {
        endsAfter: [{ type: 'device-explodes' }, { type: 'device-defused' }],
        aftermathMinutes: 2,
        hardLimitMinutes: 30,
        win: [{ type: 'fact', key: 'device.state', equals: 'defused' }],
        ...loop,
      },
      flags: {
        exports: {
          bomberInCellar: [{ type: 'fact', key: 'bomber.place', equals: 'cellar' }],
          deviceExploded: [{ type: 'fact', key: 'device.state', equals: 'exploded' }],
        },
      },
      places: [{ id: 'street' }, { id: 'cellar' }],
      travel: { defaultMinutes: 1 },
      facts: { 'device.state': 'unarmed' },
      npcs: [
        {
          id: 'bomber',
          place: 'street',
          tasks: {
            arm: {
              priority: 50,
              steps: [
                { do: 'go', to: 'cellar' },
                { do: 'wait', minutes: 2 },
                {
                  do: 'effects',
                  effects: [
                    { type: 'set-fact', key: 'device.state', value: 'armed' },
                    { type: 'emit', event: 'device-armed' },
                  ],
                },
              ],
            },
            chat: { priority: 60, steps: [{ do: 'wait', minutes: 8 }] },
          },
          schedule: [{ task: 'arm', at: '23:05' }],
        },
      ],
      triggers: [
        { id: 'fuse', when: { type: 'device-armed' }, then: [{ type: 'emit', event: 'fuse-burnt', afterMinutes: 10 }] },
        {
          id: 'boom',
          when: { type: 'fuse-burnt' },
          if: [{ type: 'fact', key: 'device.state', equals: 'armed' }],
          then: [
            { type: 'set-fact', key: 'device.state', value: 'exploded' },
            { type: 'emit', event: 'device-explodes' },
          ],
        },
      ],
    }),
    { rules },
  );

const defuse = [
  { type: 'set-fact', key: 'device.state', value: 'defused' },
  { type: 'emit', event: 'device-defused' },
];

describe('World', () => {
  it('builds the world from level data and steps NPCs, events and triggers in order', () => {
    const world = new World(bombLevel(), rules);

    expect(world.facts.snapshot()).toEqual({ 'bomber.place': 'street', 'bomber.task': null, 'device.state': 'unarmed' });
    expect(world.clock).toBe('23:00');

    while (world.facts.get('device.state') !== 'armed') world.step();

    expect(world.elapsed).toBe(81);
    expect(world.clock).toBe('23:08');
    expect(world.events.pending()).toMatchObject([{ type: 'fuse-burnt', tick: 180 }]);
  });

  it('records the detective as the cause of what they do', () => {
    const world = new World(bombLevel(), rules);

    world.apply([{ type: 'npc-add-task', npc: 'bomber', task: 'chat' }]);
    world.step();

    expect(world.npcs.switches).toEqual([{ tick: 0, npc: 'bomber', from: null, to: 'chat', cause: 'detective' }]);
    expect(world.test([{ type: 'fact', key: 'bomber.task', equals: 'chat' }])).toBe(true);
  });
});

describe('LoopController', () => {
  it('ends the loop an aftermath after the crime resolves', () => {
    const loop = new LoopController(bombLevel(), rules);

    expect(loop.endsAt).toBe(300);
    expect(loop.run(180)).toBeNull();
    expect(loop.endsAt).toBe(300);
    expect(loop.run(1)).toBeNull();
    expect(loop.endsAt).toBe(200);

    const outcome = loop.run();
    expect(outcome).toMatchObject({ reason: 'resolved', resolution: { type: 'device-explodes', tick: 180 }, endedAt: 200, won: false, flags: {} });
    expect(loop.world.elapsed).toBe(200);
    expect(loop.step()).toBe(outcome);
    expect(loop.world.elapsed).toBe(200);
  });

  it('ends later when the criminals are delayed', () => {
    const loop = new LoopController(bombLevel(), rules);

    loop.world.apply([{ type: 'npc-add-task', npc: 'bomber', task: 'chat' }]);

    expect(loop.run()).toMatchObject({ reason: 'resolved', resolution: { tick: 211 }, endedAt: 231 });
  });

  it('ends at the hard limit, which also cuts the aftermath short, and never wins there', () => {
    const stalled = new LoopController(bombLevel({ hardLimitMinutes: 15 }), rules);
    stalled.world.apply([{ type: 'set-fact', key: 'device.state', value: 'defused' }]);
    expect(stalled.run()).toMatchObject({ reason: 'hard-limit', resolution: null, endedAt: 150, won: false, flags: {} });

    const cut = new LoopController(bombLevel({ hardLimitMinutes: 19 }), rules);
    expect(cut.run()).toMatchObject({ reason: 'resolved', resolution: { tick: 180 }, endedAt: 190 });
  });

  it('wins on world state, and exports flags for the next level', () => {
    const loop = new LoopController(bombLevel(), rules);
    loop.run(81);
    loop.world.apply(defuse);

    expect(loop.run()).toMatchObject({
      reason: 'resolved',
      resolution: { type: 'device-defused', tick: 81 },
      endedAt: 101,
      won: true,
      flags: { bomberInCellar: true, deviceExploded: false },
    });
  });

  it('resets by rebuilding from level data, with nothing left over', () => {
    const loop = new LoopController(bombLevel(), rules);
    loop.run(81);
    loop.world.apply(defuse);
    loop.run();
    const first = loop.world;

    loop.reset();

    expect(loop.loopNumber).toBe(2);
    expect(loop.outcome).toBeNull();
    expect(loop.world).not.toBe(first);
    expect(loop.world.elapsed).toBe(0);
    expect(loop.world.facts.snapshot()).toEqual(new World(bombLevel(), rules).facts.snapshot());

    // The old world no longer counts, even if something still steps it.
    first.apply(defuse);
    first.step();
    expect(loop.endsAt).toBe(300);

    const fresh = new LoopController(bombLevel(), rules);
    expect(loop.run()).toEqual(fresh.run());
    expect(loop.world.events.log).toEqual(fresh.world.events.log);
  });
});
