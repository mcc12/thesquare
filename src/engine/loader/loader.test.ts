import { describe, expect, it } from 'vitest';

import { expectNumber } from '../events/rules';
import { smallMap } from '../nav/testSupport';
import { createRuleRegistry, defineLevel, loadLevel, loadLevelOrThrow } from './load';
import { travelTime } from './resolve';
import type { LevelDefinition, StoryManifest } from './types';
import { validateLevel } from './validate';

const rules = createRuleRegistry();

const base = (): LevelDefinition =>
  defineLevel({
    id: 'test',
    seed: 1930,
    time: { start: '23:00', ticksPerMinute: 10 },
    loop: {
      endsAfter: [{ type: 'device-explodes' }],
      aftermathMinutes: 2,
      hardLimitMinutes: 30,
      win: [{ type: 'fact', key: 'device.defused', equals: true }],
    },
    places: [{ id: 'street' }, { id: 'shop' }, { id: 'cellar' }],
    travel: { defaultMinutes: 3, routes: [{ from: 'street', to: 'shop', minutes: 1 }] },
    facts: { 'device.defused': false },
    npcs: [
      {
        id: 'grocer',
        place: 'street',
        tasks: { open: { priority: 10, steps: [{ do: 'go', to: 'shop' }, { do: 'wait', minutes: 5 }] } },
        schedule: [{ task: 'open', at: '23:00' }],
      },
    ],
    triggers: [{ id: 'bell', when: { type: 'bell' }, then: [{ type: 'npc-add-task', npc: 'grocer', task: 'open' }] }],
  });

/** A level that depends on whether Sal survived the previous one. */
const sequel = (): LevelDefinition => ({
  ...base(),
  flags: { uses: ['salAlive'], exports: { grocerOpened: [{ type: 'fact', key: 'grocer.task', equals: 'open' }] } },
  places: [...base().places, { id: 'hospital', ifFlags: { salAlive: false } }],
  facts: { 'shop.mood': 'busy', 'shop.open': false },
  factVariants: [{ ifFlags: { salAlive: false }, facts: { 'shop.mood': 'grim' } }],
  npcs: [
    {
      ...base().npcs[0],
      tasks: { ...base().npcs[0].tasks, visit: { priority: 20, steps: [{ do: 'wait', minutes: 1 }] } },
      schedule: [
        { task: 'open', at: '23:00' },
        { task: 'visit', at: '23:05', ifFlags: { salAlive: false } },
      ],
    },
    { id: 'sal', place: 'shop', tasks: { rest: { priority: 5, steps: [{ do: 'wait', minutes: 2 }] } }, schedule: [], ifFlags: { salAlive: true } },
    { id: 'nurse', place: 'hospital', tasks: {}, schedule: [], ifFlags: { salAlive: false } },
  ],
  triggers: [
    ...(base().triggers ?? []),
    { id: 'wake-sal', ifFlags: { salAlive: true }, when: { type: 'bell' }, then: [{ type: 'npc-add-task', npc: 'sal', task: 'rest' }] },
  ],
});

describe('loadLevel', () => {
  it('resolves a valid level', () => {
    const result = loadLevel(base(), { rules });
    if (!result.ok) throw new Error(result.errors.join('\n'));
    const { level } = result;

    expect(level.places).toEqual(['street', 'shop', 'cellar']);
    expect(level.time).toEqual({ startMinute: 23 * 60, ticksPerMinute: 10 });
    expect(level.facts).toEqual({ 'device.defused': false });
    expect(level.flags).toEqual({});
    expect(level.npcs.map((npc) => npc.id)).toEqual(['grocer']);
    expect(level.triggers.map((trigger) => trigger.id)).toEqual(['bell']);

    const travel = travelTime(level.travel);
    expect([travel('street', 'shop'), travel('shop', 'street'), travel('street', 'cellar'), travel('shop', 'shop')]).toEqual([
      1, 1, 3, 0,
    ]);
  });

  it('reads the map, which needs an area for every place', () => {
    const level = loadLevelOrThrow({ ...base(), map: smallMap() }, { rules });

    expect([...(level.map?.areas.keys() ?? [])].sort()).toEqual(['cellar', 'shop', 'street']);
    expect(level.map?.start.marker.id).toBe('start');
    expect(loadLevelOrThrow(base(), { rules }).map).toBeUndefined();
    expect(validateLevel({ ...sequel(), map: smallMap() }, rules)).toEqual([
      'with salAlive=false: places[3].id: no area "hospital" on the map',
    ]);
    expect(validateLevel({ ...base(), map: { ...smallMap(), start: { marker: 'roof', facing: 'north' } } }, rules)).toEqual([
      'map.start.marker: no marker "roof"',
    ]);
  });
  it("chooses variants by the previous level's flags", () => {
    const alive = loadLevelOrThrow(sequel(), { rules, flags: { salAlive: true, unrelated: true } });
    const dead = loadLevelOrThrow(sequel(), { rules, flags: { salAlive: false } });

    expect(alive.flags).toEqual({ salAlive: true });
    expect(alive.places).toEqual(['street', 'shop', 'cellar']);
    expect(alive.npcs.map((npc) => npc.id)).toEqual(['grocer', 'sal']);
    expect(alive.npcs[0].schedule).toEqual([{ task: 'open', at: '23:00' }]);
    expect(alive.facts).toEqual({ 'shop.mood': 'busy', 'shop.open': false });
    expect(alive.exports).toEqual({ grocerOpened: [{ type: 'fact', key: 'grocer.task', equals: 'open' }] });
    expect(alive.triggers.map((trigger) => trigger.id)).toEqual(['bell', 'wake-sal']);
    expect(alive.triggers[1]).not.toHaveProperty('ifFlags');

    expect(dead.places).toEqual(['street', 'shop', 'cellar', 'hospital']);
    expect(dead.npcs.map((npc) => npc.id)).toEqual(['grocer', 'nurse']);
    expect(dead.npcs[0].schedule).toEqual([
      { task: 'open', at: '23:00' },
      { task: 'visit', at: '23:05' },
    ]);
    expect(dead.npcs[0].schedule[1]).not.toHaveProperty('ifFlags');
    expect(dead.facts).toEqual({ 'shop.mood': 'grim', 'shop.open': false });
    expect(dead.triggers.map((trigger) => trigger.id)).toEqual(['bell']);

    expect(loadLevel(sequel(), { rules })).toEqual({
      ok: false,
      errors: ['flags: needs a value for "salAlive" from the previous level'],
    });
  });

  it('throws with every error listed', () => {
    expect(() => loadLevelOrThrow({ ...base(), seed: true, id: 'broken' }, { rules })).toThrow(
      'Level "broken" has errors:\n  seed: must be a number or text',
    );
  });
});

describe('validateLevel', () => {
  it('reports authoring errors with the path to the field at fault', () => {
    const broken = {
      ...base(),
      extra: 1,
      seed: true,
      time: { start: '25:00', ticksPerMinute: 0.5 },
      loop: { endsAfter: [], aftermathMinutes: 2, hardLimitMinutes: 30, win: [{ type: 'fact', key: 'x' }] },
      places: [{ id: 'street' }, { id: 'shop' }, { id: 'street' }],
      travel: {
        defaultMinutes: 3,
        routes: [
          { from: 'street', to: 'roof', minutes: 1 },
          { from: 'shop', to: 'street', minutes: 2 },
          { from: 'street', to: 'shop', minutes: 2 },
        ],
      },
      facts: { 'grocer.place': 'shop', 'detective.place': 'street', crowd: [] },
      npcs: [
        {
          id: 'grocer',
          place: 'street',
          tasks: {
            open: {
              priority: 'high',
              steps: [{ do: 'go', to: 'shop' }, { do: 'wait', minutes: -1 }, { do: 'fly' }, 'rest'],
              onFail: 'open',
            },
          },
          schedule: [{ task: 'close', at: '23:00' }, { task: 'open' }],
        },
        { id: 'shop', place: 'street', tasks: {}, schedule: [] },
        { id: 'detective', place: 'street', tasks: {}, schedule: [] },
      ],
      triggers: [{ id: 'bell', when: { type: 'bell' }, onze: true, then: [{ type: 'npc-add-task', npc: 'grocer', task: 'sleep' }] }],
    };

    expect(validateLevel(broken, rules)).toEqual([
      'extra: unknown field; expected id, seed, time, loop, flags, map, places, travel, facts, factVariants, npcs, triggers, conversations, items, clues or deductions',
      'seed: must be a number or text',
      'time.start: must be a 24-hour time such as "23:05"',
      'time.ticksPerMinute: must be a whole number',
      'loop.endsAfter: needs at least one event',
      'loop.win[0].key: needs equals, notEquals, atLeast or atMost',
      'places[2].id: "street" is listed twice',
      'travel.routes[0].to: no place "roof"',
      'travel.routes[2].to: the route between street and shop is listed twice',
      'facts.grocer.place: is set by the engine',
      'facts.detective.place: is set by the engine',
      'facts.crowd: must be text, a finite number, true, false or null',
      'npcs.grocer.tasks.open.priority: must be a number',
      'npcs.grocer.tasks.open.steps[1].minutes: must be from 0 to ∞',
      'npcs.grocer.tasks.open.steps[2].do: must be "go", "approach", "enter", "exit", "wait", "wait-until", "use", "reserve", "release", "say" or "effects"',
      'npcs.grocer.tasks.open.steps[3]: must be an object',
      'npcs.grocer.tasks.open.onFail: cannot fall back to the same task',
      'npcs.grocer.schedule[0].task: grocer has no task "close"',
      'npcs.grocer.schedule[1].at: needs either "at" (a time) or "after" (an event), not both',
      'npcs.shop.id: "shop" is also a place',
      'npcs.detective.id: "detective" is the player',
      'triggers.bell.onze: unknown field; expected id, when, if, then or once',
      'triggers.bell.then[0].task: grocer has no task "sleep"',
    ]);
  });

  it('checks the shape of variants before anything else', () => {
    const level = {
      ...sequel(),
      places: [{ id: 'street', ifFlags: { salDead: true } }, 'shop'],
      npcs: [{ ...base().npcs[0], schedule: [{ task: 'open', at: '23:00', ifFlags: { salAlive: 'yes' } }] }],
      factVariants: [{ ifFlags: { salAlive: true } }],
    };

    expect(validateLevel(null, rules)).toEqual(['level: must be an object']);
    expect(validateLevel(level, rules)).toEqual([
      'places[0].ifFlags.salDead: is not in flags.uses',
      'places[1]: must be an object',
      'npcs[0].schedule[0].ifFlags.salAlive: must be true or false',
      'factVariants[0].facts: must be an object',
    ]);
  });

  it('checks every combination of flags, naming the flags that cause an error', () => {
    const level = {
      ...sequel(),
      flags: { uses: ['salAlive', 'doyleSuspicious'] },
      travel: { defaultMinutes: 3, routes: [{ from: 'street', to: 'hospital', minutes: 5 }] },
      npcs: [
        { ...sequel().npcs[0], place: 'roof' },
        { id: 'sal', place: 'shop', tasks: { visit: { priority: 5, steps: [] } }, schedule: [], ifFlags: { salAlive: true } },
      ],
      triggers: [
        { id: 'visit', when: { type: 'bell' }, then: [{ type: 'npc-add-task', npc: 'sal', task: 'visit' }] },
        { id: 'odd', when: { type: 'bell' }, then: [{ type: 'npc-add-task', npc: 'sal', task: 'visit' }], once: 'yes' },
      ],
    };

    expect(validateLevel(level, rules)).toEqual([
      'with salAlive=true: travel.routes[0].to: no place "hospital"',
      'npcs.grocer.place: no place "roof"',
      'triggers.odd.once: must be true or false',
      'with salAlive=false: triggers.visit.then[0].npc: no npc "sal"',
      'with salAlive=false: triggers.odd.then[0].npc: no npc "sal"',
    ]);
  });

  it('checks clues and deductions, including ones that can never be reached', () => {
    const level = {
      ...base(),
      triggers: [{ id: 'bell', when: { type: 'bell' }, then: [{ type: 'learn', clue: 'noise' }] }],
      clues: [{ id: 'bell-heard', text: 'clue-bell' }],
      deductions: [
        { id: 'a', text: 'a-text', needs: ['b'] },
        { id: 'b', text: 'b-text', needs: ['a', 'bell-heard'] },
        { id: 'c', text: 'c-text', needs: ['bell-heard', 'smell'] },
        { id: 'bell-heard', text: 'c-text', needs: [] },
      ],
    };

    expect(validateLevel(level, rules)).toEqual([
      'triggers.bell.then[0].clue: no clue "noise"',
      'deductions.c.needs[1]: no clue or deduction "smell"',
      'deductions.bell-heard.id: "bell-heard" is also a clue',
      'deductions.bell-heard.needs: needs at least one clue',
      'deductions.a.needs: can never be reached',
      'deductions.b.needs: can never be reached',
    ]);
  });

  it('checks conversations: who they are with, their nodes, and what options need', () => {
    const level = {
      ...base(),
      conversations: [
        {
          id: 'grocer',
          with: 'grocer',
          start: 'hello',
          nodes: {
            hello: {
              line: 'grocer-hello',
              options: [
                { text: 'say-bell', needs: ['bell-heard'], minutes: -1, next: 'bye' },
                { text: 'say-smell', needs: ['smell'], next: 'nowhere' },
              ],
            },
            bye: { line: 'grocer-bye' },
          },
        },
        { id: 'ghost', with: 'ghost', start: 'none', nodes: {} },
      ],
      clues: [{ id: 'bell-heard', text: 'clue-bell' }],
    };

    expect(validateLevel(level, rules)).toEqual([
      'conversations.grocer.nodes.hello.options[0].minutes: must be from 0 to ∞',
      'conversations.grocer.nodes.hello.options[1].needs[0]: no clue or deduction "smell"',
      'conversations.grocer.nodes.hello.options[1].next: no node "nowhere"',
      'conversations.ghost.with: no npc "ghost"',
      'conversations.ghost.start: no node "none"',
    ]);
  });

  it("validates a story's own rules", () => {
    const story: Pick<StoryManifest, 'rules'> = {
      rules: (registry) =>
        void registry.defineEffect('ring-bell', {
          params: ['times'],
          apply: () => {},
          validate: (spec, check) => expectNumber(spec, check, 'times', { min: 1, whole: true }),
        }),
    };
    const level = {
      ...base(),
      triggers: [{ id: 'bell', when: { type: 'bell' }, then: [{ type: 'ring-bell', times: 0, loud: true }] }],
    };

    expect(validateLevel(level, createRuleRegistry(story))).toEqual([
      'triggers.bell.then[0].loud: unknown field; expected type or times',
      'triggers.bell.then[0].times: must be from 1 to ∞',
    ]);
    expect(validateLevel(level, rules)).toEqual(['triggers.bell.then[0].type: unknown effect "ring-bell"']);
  });
});
