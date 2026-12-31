import { describe, expect, it } from 'vitest';

import { EventSystem } from '../events/events';
import { RuleRegistry } from '../events/rules';
import { FactStore } from '../sim/facts';
import { createTimeScale } from '../sim/time';
import { NpcSystem } from './controller';
import { npcHarness } from './testSupport';
import type { NpcDefinition, NpcRuleContext, TaskDefinition } from './types';

const lifecycle = ['task-started', 'task-resumed', 'task-interrupted', 'task-abandoned', 'task-failed', 'task-done'];

/** Opens the shop 4 minutes after setting off at 23:01, unless held up. */
const grocer: NpcDefinition = {
  id: 'grocer',
  place: 'home',
  tasks: {
    'open-shop': {
      priority: 30,
      steps: [
        { do: 'go', to: 'shop' },
        { do: 'wait', minutes: 2 },
        { do: 'effects', effects: [{ type: 'set-fact', key: 'shop.open', value: true }] },
        { do: 'say', line: 'grocer-open' },
      ],
    },
    chat: { priority: 60, steps: [{ do: 'say', line: 'grocer-chat' }, { do: 'wait', minutes: 4 }] },
  },
  schedule: [{ task: 'open-shop', at: '23:01' }],
};

/** Buys a fuse once the shop is open, then plants it 3 minutes after buying it. */
const fixer: NpcDefinition = {
  id: 'fixer',
  place: 'street',
  tasks: {
    'buy-fuse': {
      priority: 50,
      preconditions: [{ type: 'fact', key: 'shop.open', equals: true }],
      steps: [{ do: 'go', to: 'shop' }, { do: 'use', target: 'till', minutes: 2 }],
    },
    plant: {
      priority: 50,
      steps: [{ do: 'go', to: 'alley' }, { do: 'effects', effects: [{ type: 'set-fact', key: 'device.armed', value: true }] }],
    },
  },
  schedule: [
    { task: 'buy-fuse', at: '23:00' },
    { task: 'plant', after: { event: { type: 'task-done', where: { npc: 'fixer', task: 'buy-fuse' } }, minutes: 3 } },
  ],
};

const waiter = (id: string, task: TaskDefinition, extra: Record<string, TaskDefinition> = {}): NpcDefinition => ({
  id,
  place: 'home',
  tasks: { main: task, ...extra },
  schedule: [{ task: 'main', at: '23:00' }],
});

describe('NpcSystem', () => {
  it('runs a task released at a clock time, step by step', () => {
    const { facts, system, runTo, timeline } = npcHarness([grocer]);

    runTo(2);
    expect(facts.get('grocer.place')).toBeNull();
    runTo(10);

    expect(timeline()).toEqual([
      '1 task-started npc=grocer task=open-shop',
      '1 npc-departed npc=grocer from=home to=shop',
      '3 npc-arrived npc=grocer place=shop',
      '5 npc-said npc=grocer line=grocer-open',
      '5 task-done npc=grocer task=open-shop',
    ]);
    expect(facts.snapshot()).toMatchObject({ 'grocer.place': 'shop', 'grocer.task': null, 'shop.open': true });
    expect(system.switches).toEqual([
      { tick: 1, npc: 'grocer', from: null, to: 'open-shop', cause: 'schedule at 23:01' },
      { tick: 5, npc: 'grocer', from: 'open-shop', to: null, cause: 'done' },
    ]);
  });

  it('holds a task until its preconditions hold, and releases tasks after events', () => {
    const { facts, system, runTo, timeline } = npcHarness([grocer, fixer]);

    runTo(20);

    expect(timeline(['task-started', 'task-done']).filter((line) => line.includes('fixer'))).toEqual([
      '5 task-started npc=fixer task=buy-fuse',
      '9 task-done npc=fixer task=buy-fuse',
      '12 task-started npc=fixer task=plant',
      '14 task-done npc=fixer task=plant',
    ]);
    expect(facts.get('device.armed')).toBe(true);
    expect(system.switches.find((change) => change.to === 'plant')?.cause).toMatch(/^schedule after task-done #\d+$/);
  });

  it('lets a higher-priority task preempt, resuming the old one, so delays ripple down the chain', () => {
    const { events, facts, system, runTo, timeline } = npcHarness([grocer, fixer], {
      triggers: [
        {
          id: 'detective-chats',
          when: { type: 'detective-talks', where: { npc: 'grocer' } },
          then: [{ type: 'npc-add-task', npc: 'grocer', task: 'chat' }],
        },
      ],
    });

    runTo(3);
    events.emit('detective-talks', { npc: 'grocer' }, 1);
    runTo(30);

    expect(timeline(lifecycle).filter((line) => line.includes('grocer'))).toEqual([
      '1 task-started npc=grocer task=open-shop',
      '4 task-interrupted npc=grocer task=open-shop by=chat',
      '4 task-started npc=grocer task=chat',
      '8 task-done npc=grocer task=chat',
      '9 task-resumed npc=grocer task=open-shop',
      '11 task-done npc=grocer task=open-shop',
    ]);
    expect(system.switches.filter((change) => change.npc === 'grocer').map(({ tick, cause }) => `${tick} ${cause}`)).toEqual([
      '1 schedule at 23:01',
      '4 trigger detective-chats',
      '8 done',
      '9 resume after chat',
      '11 done',
    ]);
    expect(timeline(['task-done']).at(-1)).toBe('20 task-done npc=fixer task=plant');
    expect(facts.get('device.armed')).toBe(true);
  });

  it('makes a task of equal priority wait its turn', () => {
    const { system, runTo, timeline } = npcHarness([
      waiter('a', { priority: 10, steps: [{ do: 'wait', minutes: 3 }] }, { other: { priority: 10, steps: [] } }),
    ]);

    runTo(1);
    system.addTask('a', 'other', 'detective');
    runTo(10);

    expect(timeline(lifecycle)).toEqual([
      '0 task-started npc=a task=main',
      '3 task-done npc=a task=main',
      '4 task-started npc=a task=other',
      '4 task-done npc=a task=other',
    ]);
  });

  it('restarts or abandons an interrupted task when told to', () => {
    const sweep = (onInterrupt: 'restart' | 'abandon'): TaskDefinition => ({
      priority: 10,
      onInterrupt,
      steps: [{ do: 'wait', minutes: 3 }],
    });
    const rest: TaskDefinition = { priority: 20, steps: [{ do: 'wait', minutes: 1 }] };
    const { system, runTo, timeline } = npcHarness([
      waiter('a', sweep('restart'), { rest }),
      waiter('b', sweep('abandon'), { rest }),
    ]);

    runTo(1);
    system.addTask('a', 'rest', 'detective');
    system.addTask('b', 'rest', 'detective');
    runTo(10);

    expect(timeline(lifecycle)).toEqual([
      '0 task-started npc=a task=main',
      '0 task-started npc=b task=main',
      '2 task-interrupted npc=a task=main by=rest',
      '2 task-started npc=a task=rest',
      '2 task-interrupted npc=b task=main by=rest',
      '2 task-abandoned npc=b task=main reason=interrupted',
      '2 task-started npc=b task=rest',
      '3 task-done npc=a task=rest',
      '3 task-done npc=b task=rest',
      '4 task-started npc=a task=main',
      '7 task-done npc=a task=main',
    ]);
  });

  it('stops an interrupted traveller at the nearer end of the trip', () => {
    const trip: TaskDefinition = { priority: 10, steps: [{ do: 'go', to: 'docks' }] };
    const duck: TaskDefinition = { priority: 50, steps: [{ do: 'wait', minutes: 1 }] };
    const { system, runTo, timeline } = npcHarness([waiter('early', trip, { duck }), waiter('late', trip, { duck })], {
      travel: () => 10,
    });

    runTo(2);
    system.addTask('early', 'duck', 'detective');
    runTo(4);
    system.addTask('late', 'duck', 'detective');
    runTo(20);

    expect(timeline(['npc-departed', 'npc-arrived', 'task-done']).filter((line) => !line.includes('duck'))).toEqual([
      '0 npc-departed npc=early from=home to=docks',
      '0 npc-departed npc=late from=home to=docks',
      '3 npc-arrived npc=early place=home',
      '5 npc-departed npc=early from=home to=docks',
      '5 npc-arrived npc=late place=docks',
      '7 task-done npc=late task=main',
      '15 npc-arrived npc=early place=docks',
      '15 task-done npc=early task=main',
    ]);
    expect(system.state('early')).toEqual({ id: 'early', place: 'docks', task: null, step: null, queued: [] });
  });

  it('makes NPCs take turns with a reservation, giving up after a timeout', () => {
    const call = (minutes: number, timeoutMinutes?: number): TaskDefinition => ({
      priority: 30,
      onFail: timeoutMinutes === undefined ? undefined : 'give-up',
      steps: [{ do: 'use', target: 'phone', minutes, timeoutMinutes }],
    });
    const later = (npc: NpcDefinition): NpcDefinition => ({ ...npc, schedule: [{ task: 'main', at: '23:01' }] });
    const { facts, system, runTo, timeline } = npcHarness([
      waiter('a', call(3)),
      later(waiter('b', call(1, 1), { 'give-up': { priority: 30, steps: [{ do: 'say', line: 'gave-up' }] } })),
      later(waiter('c', call(2))),
    ]);

    runTo(2);
    expect(facts.get('phone.reservedBy')).toBe('a');
    runTo(4);
    expect(facts.get('phone.reservedBy')).toBe('c');
    runTo(10);

    expect(timeline(['npc-used', 'task-failed', 'npc-said'])).toEqual([
      '2 task-failed npc=b task=main reason=blocked',
      '3 npc-used npc=a target=phone',
      '3 npc-said npc=b line=gave-up',
      '5 npc-used npc=c target=phone',
    ]);
    expect(facts.get('phone.reservedBy')).toBeNull();
    expect(system.switches.filter((change) => change.npc === 'b').map(({ tick, cause }) => `${tick} ${cause}`)).toEqual([
      '1 schedule at 23:01',
      '2 failed: blocked',
      '3 fallback from main (blocked)',
      '3 done',
    ]);
  });

  it('lets go of reservations when interrupted and claims them again on resuming, failing if taken', () => {
    const serve: TaskDefinition = {
      priority: 30,
      steps: [
        { do: 'reserve', target: 'stool' },
        { do: 'wait', minutes: 5 },
        { do: 'release', target: 'stool' },
      ],
    };
    const phone: TaskDefinition = { priority: 60, steps: [{ do: 'wait', minutes: 2 }] };
    const drunk: NpcDefinition = {
      id: 'drunk',
      place: 'bar',
      tasks: { sit: { priority: 10, steps: [{ do: 'use', target: 'stool', minutes: 10 }] } },
      schedule: [{ task: 'sit', at: '23:03' }],
    };
    const run = (npcs: NpcDefinition[]) => {
      const harness = npcHarness(npcs);
      harness.runTo(1);
      harness.system.addTask('barman', 'phone', 'detective');
      harness.runTo(2);
      const duringCall = harness.facts.get('stool.reservedBy');
      harness.runTo(20);
      return { duringCall, lines: harness.timeline(['task-resumed', 'task-failed', 'task-done']) };
    };

    const alone = run([waiter('barman', serve, { phone })]);
    expect(alone.duringCall).toBeNull();
    expect(alone.lines).toEqual([
      '4 task-done npc=barman task=phone',
      '5 task-resumed npc=barman task=main',
      '10 task-done npc=barman task=main',
    ]);

    const crowded = run([waiter('barman', serve, { phone }), drunk]);
    expect(crowded.lines).toEqual([
      '4 task-done npc=barman task=phone',
      '5 task-resumed npc=barman task=main',
      '5 task-failed npc=barman task=main reason=lost-reservation',
      '13 task-done npc=drunk task=sit',
    ]);
  });

  it('fails tasks that miss their deadline, queued or active, and falls back', () => {
    const complain = { priority: 30, steps: [{ do: 'say' as const, line: 'too-late' }] };
    const { runTo, timeline } = npcHarness([
      waiter('driver', { priority: 30, deadline: '23:05', onFail: 'complain', preconditions: [{ type: 'fact', key: 'truck.here', equals: true }], steps: [] }, { complain }),
      waiter('porter', { priority: 10, deadline: '23:02', steps: [{ do: 'wait', minutes: 10 }] }),
    ]);

    runTo(10);

    expect(timeline(['task-failed', 'npc-said'])).toEqual([
      '3 task-failed npc=porter task=main reason=deadline',
      '6 task-failed npc=driver task=main reason=deadline',
      '6 npc-said npc=driver line=too-late',
    ]);
  });

  it('cancels a task for the rest of the loop, and ignores a task added twice', () => {
    const patrol: NpcDefinition = {
      ...waiter('constable', { priority: 10, steps: [{ do: 'wait', minutes: 3 }] }),
      schedule: [
        { task: 'main', at: '23:00' },
        { task: 'main', at: '23:10' },
      ],
    };
    const { events, system, runTo, timeline } = npcHarness([patrol], {
      triggers: [{ id: 'stand-down', when: { type: 'whistle' }, then: [{ type: 'npc-cancel-task', npc: 'constable', task: 'main' }] }],
    });

    events.emit('whistle', {}, 1);
    runTo(20);

    expect(timeline(lifecycle)).toEqual([
      '0 task-started npc=constable task=main',
      '1 task-abandoned npc=constable task=main reason=cancelled',
    ]);
    expect(system.switches.at(-1)).toEqual({ tick: 1, npc: 'constable', from: 'main', to: null, cause: 'cancelled by trigger stand-down' });
    expect(system.addTask('constable', 'main', 'detective')).toBe(true);
    expect(system.addTask('constable', 'main', 'detective')).toBe(false);
  });

  it('fails loudly on mistakes in data or in the order of the world step', () => {
    const options = {
      events: new EventSystem(),
      facts: new FactStore(),
      rules: new RuleRegistry<NpcRuleContext>(),
      time: createTimeScale('23:00', 1),
      travel: () => 1,
      contextFor: () => {
        throw new Error('unused');
      },
    };
    const lost = { ...grocer, schedule: [{ task: 'dance', at: '23:00' }] };

    expect(() => new NpcSystem({ ...options, npcs: [lost] })).toThrow('NPC "grocer" has no task "dance"');
    expect(() => new NpcSystem({ ...options, npcs: [grocer, grocer] })).toThrow(/defined twice/);
    const system = new NpcSystem({ ...options, npcs: [grocer] });
    expect(() => system.addTask('ghost', 'chat', 'test')).toThrow('No NPC "ghost"');
    expect(() => system.update(1)).toThrow(/Handle events up to tick 1/);
  });
});
