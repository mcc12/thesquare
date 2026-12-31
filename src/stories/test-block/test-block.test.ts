import { describe, expect, it } from 'vitest';

import type { GameEvent } from '../../engine/events/events';
import type { EffectSpec } from '../../engine/events/rules';
import { createRuleRegistry, loadLevel, loadLevelOrThrow } from '../../engine/loader/load';
import { LoopController } from '../../engine/sim/loop';
import { level } from './level';
import { manifest } from './manifest';

const rules = createRuleRegistry(manifest);
const resolved = loadLevelOrThrow(level, { rules });

/** Something the detective does, and the tick they do it at. 100 ticks is one game minute. */
type Action = readonly [tick: number, effects: readonly EffectSpec[]];

const chatWith = (npc: string): EffectSpec[] => [{ type: 'npc-add-task', npc, task: 'chat' }];
const reportFixer: EffectSpec[] = [{ type: 'emit', event: 'fixer-reported' }];

/** Plays a loop to its end, doing each action at its tick. */
function play(loop: LoopController, actions: readonly Action[] = []) {
  for (const [tick, effects] of actions) {
    loop.run(tick - loop.world.elapsed);
    loop.world.apply(effects);
  }
  return loop.run();
}

const plot = (log: readonly GameEvent[]) =>
  log.filter(({ type }) => /^(device|fixer)-/.test(type)).map(({ tick, type }) => `${tick} ${type}`);

const doneAt = (log: readonly GameEvent[], npc: string, task: string) =>
  log.find(({ type, payload }) => type === 'task-done' && payload.npc === npc && payload.task === task)?.tick;

describe('test block', () => {
  it('is a valid level', () => {
    const result = loadLevel(level, { rules });

    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(manifest.levels).toContain(level);
  });

  it('explodes at 23:38 if nobody interferes', () => {
    const loop = new LoopController(resolved, rules);

    expect(play(loop)).toMatchObject({
      reason: 'resolved',
      resolution: { type: 'device-explodes', tick: 3800 },
      endedAt: 4200,
      won: false,
      flags: {},
    });
    expect(plot(loop.world.events.log)).toEqual(['1300 device-collected', '1800 device-armed', '3800 device-explodes']);
  });

  it('logs the same events in two loops with the same actions', () => {
    const actions: Action[] = [
      [900, chatWith('fixer')],
      [1900, chatWith('grocer')],
    ];
    const first = new LoopController(resolved, rules);
    const second = new LoopController(resolved, rules);
    play(first, actions);
    play(second, actions);

    expect(first.world.events.log.length).toBeGreaterThan(20);
    expect(second.world.events.log).toEqual(first.world.events.log);
    expect(second.world.npcs.switches).toEqual(first.world.npcs.switches);
    expect(second.world.facts.snapshot()).toEqual(first.world.facts.snapshot());
  });

  it('delays the explosion and the end of the loop when the fixer is kept talking', () => {
    const loop = new LoopController(resolved, rules);

    expect(play(loop, [[900, chatWith('fixer')]])).toMatchObject({
      resolution: { type: 'device-explodes', tick: 4201 },
      endedAt: 4601,
      won: false,
    });
    expect(plot(loop.world.events.log)).toEqual(['1701 device-collected', '2201 device-armed', '4201 device-explodes']);
  });

  it('keeps the plot on time when only the grocer is distracted', () => {
    const baseline = new LoopController(resolved, rules);
    const loop = new LoopController(resolved, rules);
    const expected = play(baseline);

    expect(play(loop, [[1900, chatWith('grocer')]])).toMatchObject({ endedAt: expected?.endedAt, won: false });
    expect(plot(loop.world.events.log)).toEqual(plot(baseline.world.events.log));
    expect(doneAt(loop.world.events.log, 'grocer', 'sweep')).toBeGreaterThan(
      doneAt(baseline.world.events.log, 'grocer', 'sweep') as number,
    );
  });

  it('starts every loop afresh, whatever happened in the last one', () => {
    const loop = new LoopController(resolved, rules);
    play(loop, [
      [500, reportFixer],
      [600, chatWith('grocer')],
    ]);
    loop.reset();
    const fresh = new LoopController(resolved, rules);

    expect(play(loop)).toEqual(play(fresh));
    expect(loop.world.events.log).toEqual(fresh.world.events.log);
    expect(loop.loopNumber).toBe(2);
  });

  it('wins when the fixer is reported before he fetches the device', () => {
    const loop = new LoopController(resolved, rules);

    expect(play(loop, [[500, reportFixer]])).toMatchObject({
      reason: 'resolved',
      resolution: { type: 'device-safe', tick: 1100 },
      endedAt: 1500,
      won: true,
    });
    expect(plot(loop.world.events.log)).toEqual(['500 fixer-reported', '1100 fixer-detained', '1100 device-safe']);
  });

  it('still loses when the fixer is reported after he has left the alley', () => {
    const loop = new LoopController(resolved, rules);

    expect(play(loop, [[1500, reportFixer]])).toMatchObject({ resolution: { type: 'device-explodes' }, won: false });
    expect(plot(loop.world.events.log)).toEqual([
      '1300 device-collected',
      '1500 fixer-reported',
      '1800 device-armed',
      '3800 device-explodes',
    ]);
  });

  it('runs a full loop headless in under a second', () => {
    const start = performance.now();
    const loop = new LoopController(resolved, rules);
    const outcome = play(loop, [[900, chatWith('fixer')]]);

    expect(outcome?.endedAt).toBe(4601);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
