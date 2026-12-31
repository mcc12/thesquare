import { describe, expect, it } from 'vitest';

import { Approach } from '../../engine/dialogue/approach';
import { canTalk, Conversation, conversationWith } from '../../engine/dialogue/conversation';
import { createRuleRegistry, loadLevel, loadLevelOrThrow } from '../../engine/loader/load';
import type { ResolvedLevel } from '../../engine/loader/types';
import { cellAt } from '../../engine/nav/map';
import { NavGrid } from '../../engine/nav/path';
import { cellKey, reachableFrom, walkableCells } from '../../engine/nav/reach';
import { Notebook } from '../../engine/notebook/notebook';
import { NotebookRecorder } from '../../engine/notebook/recorder';
import { defaultProfile, pronounSets } from '../../engine/persist/profile';
import { buildBlockModel, isFlat } from '../../engine/render/blockModel';
import { LoopController } from '../../engine/sim/loop';
import { clockToTick, tickToClock } from '../../engine/sim/time';
import { Waiting } from '../../engine/sim/wait';
import { World } from '../../engine/sim/world';
import { detectiveArgs } from '../../engine/ui/i18n/detectiveArgs';
import { engineMessages } from '../../engine/ui/i18n/engineMessages';
import { languages } from '../../engine/ui/i18n/languages';
import { Localizer } from '../../engine/ui/i18n/localizer';
import { level1 } from './level1';
import { manifest } from './manifest';
import { messages } from './messages';

const rules = createRuleRegistry(manifest);

describe('the Sixpenny Block', () => {
  it('is a valid level', () => {
    const result = loadLevel(level1, { rules });

    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(manifest.levels).toContain(level1);
  });

  it('has a place for every area on the map', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;

    expect([...map.areas.keys()].sort()).toEqual(level1.places.map((place) => place.id).sort());
  });

  it('can be walked from the diner counter to every walkable cell', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;
    const reached = reachableFrom(map, map.start.marker);
    const unreached = walkableCells(map).filter((cell) => !reached.has(cellKey(cell)));

    expect(cellAt(map, map.start.marker)).toMatchObject({ area: 'diner', marker: 'diner-counter' });
    expect(unreached.map((cell) => `${cellKey(cell)} ${cellAt(map, cell).area ?? 'door'}`)).toEqual([]);
  });

  it('finds routes across the block in under 2 ms', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;
    const grid = new NavGrid(map);
    const spot = (marker: string) => grid.pointAt(map.markers.get(marker)!);
    const trips = [
      [grid.pointAt({ level: 0, column: 46, row: 32 }), spot('speakeasy-stage')],
      [spot('phone'), spot('pruitt-window')],
    ] as const;
    const routes = trips.map(([from, to]) => grid.route(from, to));

    const runs = 50;
    const started = performance.now();
    for (let run = 0; run < runs; run++) {
      for (const [from, to] of trips) grid.route(from, to);
    }
    const each = (performance.now() - started) / (runs * trips.length);

    expect(routes.map((route) => route?.at(-1))).toEqual(trips.map(([, to]) => to));
    expect(routes.map((route) => [...new Set(route!.map((point) => point.level))])).toEqual([
      [0, -1],
      [0, 1],
    ]);
    expect(each).toBeLessThan(2);
  });

  it('lets the detective walk from the diner counter down to the speakeasy stage', () => {
    const world = new World(loadLevelOrThrow(level1, { rules }), rules);
    const detective = world.detective!;
    world.input({ type: 'walk-to', target: detective.grid.pointAt(world.level.map!.markers.get('speakeasy-stage')!) });

    for (let tick = 0; tick < 1200 && (tick === 0 || detective.moving); tick++) world.step();
    const visited = world.events.log.filter((event) => event.type === 'detective-arrived').map((event) => event.payload.place);

    expect(detective.moving).toBe(false);
    expect(detective.pose).toMatchObject({ level: -1, climbing: null });
    expect(world.facts.get('detective.place')).toBe('speakeasy');
    expect([visited[0], visited.at(-1)]).toEqual(['street', 'speakeasy']);
  });

  it('has the cast where the undisturbed timeline says, until the blast and the reset', () => {
    const loop = new LoopController(loadLevelOrThrow(level1, { rules }), rules);
    const { world } = loop;
    // Each time is when the story has them there.
    const timeline: readonly [string, string, string | null][] = [
      ['23:00', 'lou', 'phone-booth'],
      ['23:00', 'eddie', null],
      ['23:00', 'sal', 'barbershop'],
      ['23:00', 'vivian', 'vivian-room'],
      ['23:05', 'lou', 'pawn-shop'],
      ['23:05', 'sal', 'barbershop-back'],
      ['23:10', 'eddie', 'alley'],
      ['23:13', 'doyle', 'alley'],
      ['23:14', 'eddie', 'diner'],
      ['23:14', 'lou', 'alley'],
      ['23:18', 'eddie', 'alley'],
      ['23:20', 'emil', 'newsstand'],
      ['23:23', 'eddie', 'alley'],
      ['23:27', 'eddie', 'diner'],
      ['23:27', 'lou', 'phone-booth'],
      ['23:31', 'vivian', 'speakeasy'],
      ['23:31', 'sal', 'speakeasy'],
      ['23:32', 'joe', 'diner'],
      ['23:38', 'doyle', 'barbershop-back'],
      ['23:49', 'doyle', null],
      ['23:49', 'joe', null],
      ['23:53', 'pruitt', 'barbershop-back'],
      ['23:53', 'vivian', null],
      ['23:53', 'emil', null],
    ];
    const found = timeline.map(([time, npc]) => {
      while (world.clock !== time) loop.step();
      return [time, npc, world.facts.get(`${npc}.place`)];
    });
    while (!loop.outcome) loop.step();
    const at = (type: string) => {
      const event = world.events.log.find((entry) => entry.type === type);
      return event && tickToClock(world.level.time, event.tick);
    };
    const failed = world.events.log.filter((event) => event.type === 'task-failed');

    expect(found).toEqual(timeline);
    expect([at('bomb-planted'), at('bomb-explodes'), world.clock]).toEqual(['23:14', '23:56', '00:00']);
    expect(failed.map((event) => event.payload)).toEqual([]);
    expect(world.facts.get('sal.place')).toBe(null);
    expect(loop.outcome!.won).toBe(false);
  });

  /** Plays one loop up to `until`, standing at `marker`, writing what happens in the notebook. */
  const study = (level: ResolvedLevel, notebook: Notebook, loop: number, marker: string, until: string): void => {
    const recorder = new NotebookRecorder(notebook, level);
    const world = new World(level, rules);
    world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
    while (world.clock !== until) {
      world.step();
      recorder.record(world, loop);
    }
  };

  /** A loop being played, with the notebook, for walking up to people and talking to them. */
  const play = (level: ResolvedLevel, notebook: Notebook, loopNumber: number) => {
    const loop = new LoopController(level, rules);
    const { world } = loop;
    const recorder = new NotebookRecorder(notebook, level);
    const step = () => {
      loop.step();
      recorder.record(world, loopNumber);
    };
    const talkTo = (npc: string): Conversation => {
      const approach = new Approach();
      approach.start(npc);
      let reached: string | null = null;
      while (!(reached = approach.update(level, world)) && approach.active && !loop.outcome) step();
      if (!reached) throw new Error(`Could not reach ${npc} by ${world.clock}`);
      const pass = (ticks: number) => {
        for (let tick = 0; tick < ticks; tick++) step();
        return true;
      };
      const definition = conversationWith(level, world, npc)!;
      return new Conversation(definition, { level, world, notebook, recorder, loop: loopNumber, pass });
    };
    const say = (conversation: Conversation, text: string): void => {
      const option = conversation.choices().find((choice) => choice.text === text);
      if (!option) {
        throw new Error(`Not offered ${text}; offered ${conversation.choices().map((choice) => choice.text).join()}`);
      }
      conversation.choose(option);
    };
    const waitFor = (done: () => boolean) => {
      while (!done() && !loop.outcome) step();
    };
    const at = (clock: string) => waitFor(() => world.clock === clock);
    const walkTo = (marker: string) => world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
    return { loop, world, step, talkTo, say, waitFor, at, walkTo };
  };

  /** A notebook from three loops spent watching Lou. */
  const studied = (level: ResolvedLevel): Notebook => {
    const notebook = new Notebook(level.time.ticksPerMinute);
    study(level, notebook, 1, 'pawn-counter', '23:08');
    study(level, notebook, 2, 'alley-mouth', '23:20');
    study(level, notebook, 3, 'phone', '23:30');
    return notebook;
  };

  it('can be won by getting the diary, turning Doyle and showing Sal', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const notebook = studied(level);
    const { loop, world, step, talkTo, say } = play(level, notebook, 4);

    const pruitt = talkTo('pruitt');
    say(pruitt, 'say-listen');
    while (world.facts.get('bomb.planted') !== true) step();
    say(pruitt, 'say-read-diary');
    const doyle = talkTo('doyle');
    say(doyle, 'say-show-diary-doyle');
    say(talkTo('sal'), 'say-show-diary-sal');
    while (!loop.outcome) step();

    expect(doyle.line).toBe('doyle-turned');
    expect(world.facts.get('item.diary')).toBe(true);
    expect([world.facts.get('lou.caught'), world.facts.get('crowd.safe')]).toEqual([true, true]);
    expect([world.facts.get('lou.place'), world.facts.get('vivian.place')]).toEqual([null, null]);
    expect(world.facts.get('sal.place')).not.toBe(null);
    expect(loop.outcome!.won).toBe(true);
  });

  it('can be won by stopping the swap, with Lou\u2019s receipt to turn Doyle', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const { loop, world, step, talkTo, say } = play(level, studied(level), 4);
    const waitUntil = (clock: string) => {
      while (world.clock !== clock) step();
    };
    waitUntil('23:06');
    say(talkTo('otto'), 'say-ask-receipt');
    say(talkTo('doyle'), 'say-show-receipt-doyle');
    waitUntil('23:10');
    say(talkTo('eddie'), 'say-warn-eddie');
    while (!loop.outcome) step();

    expect([world.facts.get('bomb.planted'), world.facts.get('bomb.stopped')]).toEqual([false, true]);
    expect(world.facts.get('lou.caught')).toBe(true);
    expect(loop.outcome!.won).toBe(true);
  });

  it('can be won with Vivian clearing the room', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const { loop, world, step, talkTo, say } = play(level, studied(level), 4);
    const pruitt = talkTo('pruitt');
    say(pruitt, 'say-listen');
    while (world.facts.get('bomb.swapped') !== true) step();
    say(pruitt, 'say-read-diary');
    say(talkTo('doyle'), 'say-show-diary-doyle');
    while (world.facts.get('vivian.place') !== 'speakeasy') step();
    say(talkTo('vivian'), 'say-show-proof-vivian');
    while (!loop.outcome) step();

    expect([world.facts.get('crowd.safe'), world.facts.get('lou.caught')]).toEqual([true, true]);
    expect(loop.outcome!.won).toBe(true);
  });

  /** Starts a fourth loop and reports how it turned out. */
  const attempt = (plan: (loop: ReturnType<typeof play>) => void) => {
    const level = loadLevelOrThrow(level1, { rules });
    const playing = play(level, studied(level), 4);
    plan(playing);
    playing.waitFor(() => false);
    const fact = (key: string) => playing.world.facts.get(key);
    return { stopped: fact('bomb.stopped'), safe: fact('crowd.safe'), caught: fact('lou.caught'), won: playing.loop.outcome!.won };
  };

  it('can be won by having Eddie switch the barrels back', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at }) => {
      at('23:06');
      say(talkTo('otto'), 'say-ask-receipt');
      const pruitt = talkTo('pruitt');
      say(pruitt, 'say-listen');
      waitFor(() => world.facts.get('bomb.swapped') === true);
      say(pruitt, 'say-read-diary');
      say(talkTo('eddie'), 'say-switch-back');
      say(talkTo('doyle'), 'say-show-receipt-doyle');
    });

    expect(result).toMatchObject({ stopped: true, caught: true, won: true });
  });

  it('can be won by having Eddie carry the bomb out', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at }) => {
      at('23:06');
      say(talkTo('otto'), 'say-ask-receipt');
      say(talkTo('doyle'), 'say-show-receipt-doyle');
      waitFor(() => world.facts.get('bomb.cellar') === true);
      say(talkTo('eddie'), 'say-carry-out');
    });

    expect(result).toMatchObject({ stopped: true, caught: true, won: true });
  });

  it('can be won by cutting the wire', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at, walkTo }) => {
      at('23:06');
      say(talkTo('otto'), 'say-ask-receipt');
      say(talkTo('doyle'), 'say-show-receipt-doyle');
      say(talkTo('joe'), 'say-ask-cutters');
      say(talkTo('otto'), 'say-ask-keys');
      waitFor(() => world.facts.get('bomb.cellar') === true);
      walkTo('barrels');
      waitFor(() => world.facts.get('bomb.stopped') === true);
    });

    expect(result).toMatchObject({ stopped: true, caught: true, won: true });
  });

  it('can be won with a photograph, a telephone operator and a false raid', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at, walkTo }) => {
      at('23:06');
      say(talkTo('walt'), 'say-borrow-camera');
      walkTo('alley-mouth');
      waitFor(() => world.facts.get('item.photo') === true);
      at('23:22');
      say(talkTo('nora'), 'say-call-photo');
      at('23:32');
      say(talkTo('amos'), 'say-amos-raid');
    });

    expect(result).toMatchObject({ safe: true, caught: true, won: true });
  });

  it('can catch Lou by jamming him in the phone booth', () => {
    const result = attempt(({ world, talkTo, say, waitFor }) => {
      const pruitt = talkTo('pruitt');
      say(pruitt, 'say-listen');
      waitFor(() => world.facts.get('bomb.swapped') === true);
      say(pruitt, 'say-read-diary');
      waitFor(() => world.facts.get('lou.task') === 'call');
      say(talkTo('nora'), 'say-box-him-in');
    });

    expect(result).toMatchObject({ caught: true });
  });

  it('can catch Lou with a call from Keller and a locked door', () => {
    const result = attempt(({ talkTo, say, at }) => {
      at('23:06');
      const otto = talkTo('otto');
      say(otto, 'say-ask-receipt');
      say(talkTo('otto'), 'say-ask-keys');
      at('23:22');
      say(talkTo('nora'), 'say-call-keller');
    });

    expect(result).toMatchObject({ caught: true });
  });

  it('can be won by stopping the swap and having Sal accuse Lou', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at }) => {
      at('23:06');
      say(talkTo('otto'), 'say-ask-receipt');
      say(talkTo('mickey'), 'say-distract-doyle');
      at('23:10');
      say(talkTo('eddie'), 'say-warn-eddie');
      say(talkTo('ruth'), 'say-ask-treats');
      waitFor(() => world.facts.get('bomb.stopped') === true);
      say(talkTo('sal'), 'say-accuse-lou');
    });

    expect(result).toMatchObject({ stopped: true, caught: true, won: true });
  });

  it('lets Doyle break up Eddie\u2019s guard unless Mickey draws him off', () => {
    const swap = (distract: boolean) =>
      attempt(({ talkTo, say, at }) => {
        if (distract) say(talkTo('mickey'), 'say-distract-doyle');
        at('23:10');
        say(talkTo('eddie'), 'say-warn-eddie');
      }).stopped;

    expect([swap(false), swap(true)]).toEqual([false, true]);
  });

  it('has Lou burn the store room when the barrel goes with no decoy, unless it is smothered', () => {
    const dumped = (smother: boolean) =>
      attempt(({ world, talkTo, say, waitFor, walkTo }) => {
        waitFor(() => world.facts.get('bomb.swapped') === true);
        waitFor(() => world.facts.get('eddie.place') === 'alley');
        say(talkTo('eddie'), 'say-dump-barrel');
        waitFor(() => world.facts.get('fire.lit') === true);
        if (smother) walkTo('barrels');
        waitFor(() => world.facts.get('fire.out') === true || world.facts.get('fire.burned') === true);
        expect(world.facts.get('fire.burned')).toBe(!smother);
      });

    dumped(true);
    dumped(false);
  });

  it('lets Vivian catch her train and tell what she knows about Doyle', () => {
    const result = attempt(({ world, talkTo, say, waitFor, at }) => {
      at('23:31');
      say(talkTo('hattie'), 'say-ask-vivian');
      say(talkTo('rosie'), 'say-ask-fare');
      say(talkTo('vivian'), 'say-give-fare');
      say(talkTo('doyle'), 'say-two-envelopes');
      waitFor(() => world.facts.get('vivian.place') === null);
      expect(world.facts.get('bomb.exploded')).toBe(false);
    });

    expect(result).toMatchObject({ caught: true });
  });

  it('keeps the barrels on the truck while Rosie keeps Eddie', () => {
    attempt(({ world, talkTo, say, at }) => {
      at('23:13');
      say(talkTo('rosie'), 'say-keep-eddie');
      at('23:30');
      expect(world.facts.get('barrels.down')).toBe(false);
      at('23:45');
      expect(world.facts.get('barrels.down')).toBe(true);
    });
  });

  it('gets a detective who warns Sal without proof barred', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const { world, step, talkTo, say } = play(level, studied(level), 4);
    while (world.clock !== '23:28') step();

    const sal = talkTo('sal');
    say(sal, 'say-warn-sal');
    const again = conversationWith(level, world, 'sal')!;

    expect(sal.line).toBe('sal-thrown-out');
    expect(again.id).toBe('sal-barred');
  });

  it('lets Doyle and Lou hear each other over the stock', () => {
    const world = new World(loadLevelOrThrow(level1, { rules }), rules);
    while (world.clock !== '23:16') world.step();
    const heard = world.events.log.flatMap((event) => (event.type === 'heard' ? [`${event.payload.by} ${event.payload.line}`] : []));

    expect(heard).toEqual(expect.arrayContaining(['lou doyle-stock', 'doyle lou-stock']));
  });

  /** Steps the world to `time` on the clock, or until `done`. */
  const runTo = (world: World, time: string, done: () => boolean = () => false): void => {
    while (world.clock !== time && !done()) world.step();
  };
  /** The block with the detective setting off for `marker` at `time`. */
  const sentTo = (marker: string, time: string): World => {
    const world = new World(loadLevelOrThrow(level1, { rules }), rules);
    runTo(world, time);
    world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
    return world;
  };

  it('has Doyle move along a detective who loiters in the alley, but not past the swap', () => {
    const world = sentTo('alley-hatch', '23:08');
    runTo(world, '23:37');
    const moved = world.events.log.filter((event) => event.type === 'heard' && event.payload.line === 'doyle-move-along');

    expect(moved.map((event) => event.payload.by)).toContain('detective');
    expect(tickToClock(world.level.time, moved.at(-1)!.tick) <= '23:20').toBe(true);
    expect(world.npcs.state('doyle').task).toBe('envelope');
  });

  it('has Lou lie low while watched, then swap the barrel later', () => {
    const world = sentTo('truck-side', '23:09');
    runTo(world, '23:20', () => world.facts.get('lou.suspicion') !== 0);
    world.input({ type: 'walk-to', target: world.detective!.grid.spot('diner-counter')! });
    const planted = () => world.events.log.find((event) => event.type === 'bomb-planted');
    runTo(world, '23:40', () => planted() !== undefined);

    expect(world.events.log.filter((event) => event.type === 'task-started' && event.payload.task === 'lie-low')).toHaveLength(1);
    expect(tickToClock(world.level.time, planted()!.tick) > '23:14').toBe(true);
  });

  it('has Lou carry the bomb down the back stair if watching him puts off the swap', () => {
    const world = sentTo('truck-side', '23:09');
    runTo(world, '23:45');

    expect(world.facts.get('bomb.planted')).toBe(true);
    expect(world.facts.get('bomb.swapped')).toBe(false);
    expect(world.events.log.filter((event) => event.type === 'task-failed' && event.payload.npc === 'lou')).toEqual([]);
  });

  it('stops waiting when Doyle speaks to the detective', () => {
    const loop = new LoopController(loadLevelOrThrow(level1, { rules }), rules);
    const waiting = new Waiting(loop, () => void loop.step());
    const { world } = loop;
    runTo(world, '23:08');
    world.input({ type: 'walk-to', target: world.detective!.grid.spot('alley-hatch')! });
    runTo(world, '23:11');
    waiting.start(clockToTick(world.level.time, '23:40'));
    while (waiting.active) waiting.advance(100);

    const spoken = world.events.log.filter(
      (event) => event.type === 'heard' && event.payload.by === 'detective' && event.payload.to === 'detective',
    );
    expect(spoken).toHaveLength(1);
    expect(spoken[0].tick).toBe(world.elapsed - 1);
    expect(world.clock < '23:20').toBe(true);
  });

  it('records what the detective sees, hears and learns, and keeps it for the next loop', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const notebook = new Notebook(level.time.ticksPerMinute);
    const recorder = new NotebookRecorder(notebook, level);
    const run = (loop: number, marker: string, from: string, until: string): string[] => {
      const world = new World(level, rules);
      const learned: string[] = [];
      while (world.clock !== until) {
        if (world.clock === from) world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
        world.step();
        learned.push(...recorder.record(world, loop));
      }
      return learned;
    };

    const first = run(1, 'phone', '23:00', '23:30');
    const heard = notebook.entries.filter((entry) => entry.kind === 'heard').map((entry) => entry.line);
    const sightings = notebook.entries.filter((entry) => entry.kind === 'sighting').length;
    run(2, 'phone', '23:00', '23:30');

    expect(first).toContain('lou-call');
    expect(heard).toContain('lou-call');
    expect(sightings).toBeGreaterThan(0);
    expect(notebook.entries.filter((entry) => entry.kind === 'sighting')).toHaveLength(sightings);
    expect(notebook.entries.every((entry) => entry.loops.join() === '1,2')).toBe(true);
  });

  it('learns the clock and the swap by watching Lou, and then that there is a bomb', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const notebook = new Notebook(level.time.ticksPerMinute);
    const recorder = new NotebookRecorder(notebook, level);
    const learned: string[] = [];
    const visit = (loop: number, marker: string, until: string): void => {
      const world = new World(level, rules);
      world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
      while (world.clock !== until) {
        world.step();
        learned.push(...recorder.record(world, loop));
      }
    };

    visit(1, 'pawn-counter', '23:08');
    visit(2, 'alley-mouth', '23:20');
    visit(3, 'phone', '23:30');

    expect(learned).toEqual(expect.arrayContaining(['lou-clock', 'lou-swap', 'lou-call', 'lou-bomb']));
    expect(notebook.knows('lou-bomb')).toBe(true);
  });

  it('lets a detective who saw the swap warn Eddie, so he stays with his truck and there is no swap', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const notebook = new Notebook(level.time.ticksPerMinute);
    const recorder = new NotebookRecorder(notebook, level);
    const watch = (world: World, marker: string, until: string, loop: number): void => {
      world.input({ type: 'walk-to', target: world.detective!.grid.spot(marker)! });
      while (world.clock !== until) {
        world.step();
        recorder.record(world, loop);
      }
    };
    watch(new World(level, rules), 'alley-mouth', '23:20', 1);

    const world = new World(level, rules);
    watch(world, 'truck-side', '23:10', 2);
    const talk = (npc: string, text: string) => {
      const conversation = new Conversation(conversationWith(level, world, npc)!, {
        level,
        world,
        notebook,
        recorder,
        loop: 2,
        pass: () => true,
      });
      conversation.choose(conversation.choices().find((option) => option.text === text)!);
      return conversation;
    };
    // Mickey draws Doyle off, or he would break up the guard.
    talk('mickey', 'say-distract-doyle');
    const conversation = talk('eddie', 'say-warn-eddie');
    world.input({ type: 'walk-to', target: world.detective!.grid.spot('diner-counter')! });
    runTo(world, '23:30');

    expect(conversation.line).toBe('eddie-warned');
    expect([world.facts.get('bomb.planted'), world.facts.get('bomb.stopped')]).toEqual([false, true]);
  });

  it('offers only what the detective knows, and passes the time an option costs with Eddie held there', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const notebook = new Notebook(level.time.ticksPerMinute);
    const recorder = new NotebookRecorder(notebook, level);
    const world = new World(level, rules);
    runTo(world, '23:15');
    const pass = (ticks: number): boolean => {
      for (let tick = 0; tick < ticks; tick++) world.step();
      return true;
    };
    const conversation = new Conversation(conversationWith(level, world, 'eddie')!, { level, world, notebook, recorder, loop: 1, pass });
    const offered = conversation.choices().map((option) => option.text);
    conversation.choose(conversation.choices().find((option) => option.text === 'say-coffee-eddie')!);
    runTo(world, '23:18');

    expect(offered).toEqual(['say-ask-barrels', 'say-introduce', 'say-coffee-eddie']);
    expect(notebook.entries.filter((entry) => entry.kind === 'heard').map((entry) => entry.line)).toContain('eddie-coffee-chat');
    // Without the delay he would be back at his truck by now.
    expect(world.facts.get('eddie.place')).toBe('diner');
  });

  it('walks the detective up to someone they tapped', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const world = sentTo('alley-mouth', '23:00');
    runTo(world, '23:10');
    const approach = new Approach();
    approach.start('eddie');
    let reached: string | null = null;
    while (!reached && approach.active && world.clock !== '23:12') {
      reached = approach.update(level, world);
      world.step();
    }

    expect(reached).toBe('eddie');
    expect(canTalk(level, world, 'eddie')).toBe(true);
  });

  it('has every line the cast says, every clue and every name in all three languages', () => {
    const level = loadLevelOrThrow(level1, { rules });
    const lines = level.npcs.flatMap((npc) =>
      Object.values(npc.tasks).flatMap((task) => task.steps.flatMap((step) => (step.do === 'say' ? [step.line] : []))),
    );
    const talk = level.conversations.flatMap((conversation) =>
      Object.values(conversation.nodes).flatMap((node) => [node.line, ...(node.options ?? []).map((option) => option.text)]),
    );
    const texts = [...level.clues, ...level.deductions].map((note) => note.text);
    const names = [
      `level-${level.id}`,
      ...level.npcs.map((npc) => `person-${npc.id}`),
      ...level.places.map((place) => `place-${place}`),
      ...level.items.map((item) => item.name),
    ];
    const errors: string[] = [];
    const localizer = new Localizer(engineMessages, { onError: (error) => errors.push(error.message) });
    for (const language of languages) {
      for (const source of messages[language]) localizer.addResource(language, source);
    }
    for (const pronouns of pronounSets) {
      localizer.setVariables((language) => detectiveArgs(localizer, { ...defaultProfile(), pronouns }, language));
      for (const language of languages) {
        localizer.setLanguage(language);
        for (const id of [...lines, ...talk, ...texts, ...names]) localizer.format(id);
      }
    }

    expect(lines.length).toBeGreaterThan(0);
    expect(texts.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  it('draws a floor under every walkable cell, roofs and a ladder over the diner wall', () => {
    const map = loadLevelOrThrow(level1, { rules }).map!;
    const model = buildBlockModel(map);
    const surfaces = model.pieces.filter((piece) => isFlat(piece.box));
    const floored = (x: number, y: number, z: number): boolean =>
      surfaces.some(({ box }) => Math.abs(box.min.y - y) < 1e-6 && box.min.x <= x && x <= box.max.x && box.min.z <= z && z <= box.max.z);
    const bare = walkableCells(map).filter(
      (cell) => !floored(cell.column + 0.5, cell.level * map.storeyHeight + 0.02, cell.row + 0.5),
    );
    const roofAt = (building: string) =>
      new Set(surfaces.filter((piece) => piece.material === 'roof' && piece.buildings.includes(building)).map((piece) => piece.box.min.y));
    const [ladder] = model.ladders;

    expect(bare.map(cellKey)).toEqual([]);
    expect([...roofAt('barbershop')]).toEqual([7.02]);
    expect([...roofAt('tenement')]).toEqual([14.02]);
    expect(model.ladders).toHaveLength(1);
    expect(Math.max(...ladder.path.map((point) => point.y))).toBeCloseTo(3.5 + 0.8);
    expect(model.lamps.length).toBeGreaterThanOrEqual(6);
  });
});
