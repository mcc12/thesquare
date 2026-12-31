import { describe, expect, it } from 'vitest';

import { parseMap } from '../nav/map';
import { NavGrid } from '../nav/path';
import { npcHarness } from './testSupport';
import type { NpcDefinition, TaskDefinition } from './types';

/** A yard and a hall joined by a door, and a shed with no way in. NPCs walk 0.2 m a tick. */
const grid = new NavGrid(
  parseMap({
    cellSize: 1,
    storeyHeight: 3,
    legend: {
      a: { area: 'yard' },
      G: { area: 'yard', marker: 'gate' },
      h: { area: 'hall' },
      D: { area: 'hall', marker: 'desk' },
      s: { area: 'shed' },
    },
    floors: [{ level: 0, rows: ['##########', '#aaG+hD#s#', '##########'] }],
    links: [],
    start: { marker: 'gate', facing: 'north' },
  }),
);

const clerk = (tasks: Record<string, TaskDefinition>, at: Record<string, string> = { errand: '23:00' }): NpcDefinition => ({
  id: 'clerk',
  place: 'yard',
  tasks,
  schedule: Object.entries(at).map(([task, time]) => ({ task, at: time })),
});

const walk = (to: string, priority = 30): TaskDefinition => ({ priority, steps: [{ do: 'go', to }] });

describe('NPCs walking the map', () => {
  it('walks to a marker, keeping the area they stand in', () => {
    const { facts, system, runTo, timeline } = npcHarness([clerk({ errand: walk('desk') })], { grid });
    const body = system.body('clerk')!;
    expect(body.pose.x).toBeCloseTo(2.5);

    runTo(5);
    expect(facts.get('clerk.place')).toBe('yard');
    runTo(40);

    expect(body.pose.x).toBeCloseTo(6.5);
    expect(facts.get('clerk.place')).toBe('hall');
    expect(timeline(['npc-departed', 'npc-arrived', 'task-done'])).toEqual([
      '0 npc-departed npc=clerk from=yard to=desk',
      '12 npc-arrived npc=clerk place=hall from=yard',
      '19 task-done npc=clerk task=errand',
    ]);
  });

  it('counts being in the area as there, but walks to a marker in it', () => {
    const { system, runTo, timeline } = npcHarness(
      [clerk({ stay: walk('yard'), errand: walk('gate') }, { stay: '23:00', errand: '23:01' })],
      { grid },
    );
    runTo(10);

    expect(system.body('clerk')!.pose.x).toBeCloseTo(3.5);
    expect(timeline(['npc-departed', 'task-done'])).toEqual(['0 task-done npc=clerk task=stay', '5 task-done npc=clerk task=errand']);
  });

  it('stops where they are when interrupted, then carries on', () => {
    const { system, runTo, timeline } = npcHarness(
      [clerk({ errand: walk('desk'), pause: { priority: 60, steps: [{ do: 'wait', minutes: 10 }] } }, { errand: '23:00', pause: '23:05' })],
      { grid },
    );
    const body = system.body('clerk')!;
    runTo(5);
    const stopped = body.pose.x;
    expect(stopped).toBeGreaterThan(2.5);
    expect(stopped).toBeLessThan(5);

    runTo(14);
    expect(body.pose.x).toBe(stopped);
    runTo(40);
    expect(body.pose.x).toBeCloseTo(6.5);
    expect(timeline(['task-resumed', 'task-done']).map((line) => line.slice(line.indexOf(' ') + 1))).toEqual([
      'task-done npc=clerk task=pause',
      'task-resumed npc=clerk task=errand',
      'task-done npc=clerk task=errand',
    ]);
  });

  it('comes on to the block at a spot and leaves it again', () => {
    const porter: NpcDefinition = {
      id: 'porter',
      place: null,
      tasks: {
        early: { priority: 30, steps: [{ do: 'go', to: 'desk' }] },
        round: { priority: 30, steps: [{ do: 'enter', at: 'gate' }, { do: 'go', to: 'desk' }, { do: 'exit' }] },
      },
      schedule: [
        { task: 'early', at: '23:00' },
        { task: 'round', at: '23:05' },
      ],
    };
    const { facts, system, runTo, timeline } = npcHarness([porter], { grid });
    expect(system.body('porter')).toBeUndefined();
    expect(facts.get('porter.place')).toBeNull();

    runTo(5);
    expect(system.body('porter')!.pose.x).toBeCloseTo(3.7);
    runTo(40);

    expect(system.body('porter')).toBeUndefined();
    expect(facts.get('porter.place')).toBeNull();
    expect(timeline(['task-failed', 'npc-arrived', 'npc-left'])).toEqual([
      '0 task-failed npc=porter task=early reason=off-block',
      '5 npc-arrived npc=porter place=yard',
      '12 npc-arrived npc=porter place=hall from=yard',
      '19 npc-left npc=porter from=hall',
    ]);
  });

  it('walks up to someone who moves, and gives up after the timeout', () => {
    let visitor = { position: grid.spot('desk')!, place: 'hall' };
    const greet = (timeoutMinutes: number): TaskDefinition => ({
      priority: 30,
      steps: [{ do: 'approach', who: 'detective', timeoutMinutes }],
    });
    const { system, runTo, timeline } = npcHarness(
      [clerk({ errand: greet(60), chase: greet(3) }, { errand: '23:00', chase: '23:30' })],
      { grid, others: () => visitor },
    );
    const body = system.body('clerk')!;

    runTo(5);
    visitor = { position: grid.spot('gate')!, place: 'yard' };
    runTo(20);
    expect(Math.abs(body.pose.x - visitor.position.x)).toBeLessThanOrEqual(1.5);
    expect(timeline(['task-done'])).toHaveLength(1);

    visitor = { position: grid.spot('desk')!, place: 'hall' };
    runTo(40);
    expect(timeline(['task-failed'])).toEqual(['33 task-failed npc=clerk task=chase reason=timeout']);
  });

  it('fails a walk with no way there', () => {
    const { runTo, timeline } = npcHarness([clerk({ errand: walk('shed') })], { grid });
    runTo(0);
    expect(timeline(['task-failed'])).toEqual(['0 task-failed npc=clerk task=errand reason=no-way']);
  });
});
