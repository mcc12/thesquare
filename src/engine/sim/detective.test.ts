import { describe, expect, it } from 'vitest';

import { EventSystem } from '../events/events';
import { createRuleRegistry, defineLevel, loadLevelOrThrow } from '../loader/load';
import { parseMap, type MapDefinition } from '../nav/map';
import { NavGrid, type NavPoint } from '../nav/path';
import { Detective, walkSpeed, type DetectivePose } from './detective';
import { FactStore } from './facts';
import { ticksPerSecond } from './time';
import { World } from './world';

const rules = createRuleRegistry();
const stride = walkSpeed / ticksPerSecond;

/**
 * A shop on a street. A stair runs east from the shop down to the cellar, and a ladder climbs from
 * the east end of the street to the roof.
 */
const shopMap = (): MapDefinition => ({
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    L: { area: 'street', marker: 'ladder-foot' },
    h: { area: 'shop' },
    '1': { area: 'shop', marker: 'stair-head' },
    c: { area: 'cellar' },
    '2': { area: 'cellar', marker: 'stair-foot' },
    r: { area: 'roof' },
    R: { area: 'roof', marker: 'ladder-head' },
  },
  floors: [
    { level: -1, rows: ['########', '#cccc#2#', '#cccccc#', '########', '        '] },
    { level: 0, rows: ['########', '#hhh1  #', '#hhhhhh#', '###+####', 'sssSsssL'] },
    { level: 1, rows: ['        ', ' rrrrrr ', ' rrrrrR ', '        ', '        '] },
  ],
  links: [
    { id: 'stair', kind: 'stair', between: ['stair-head', 'stair-foot'] },
    { id: 'ladder', kind: 'ladder', between: ['ladder-foot', 'ladder-head'] },
  ],
  buildings: [{ id: 'shop', storeys: 1, areas: ['shop', 'cellar', 'roof'] }],
  start: { marker: 'start', facing: 'north' },
});

function shopWorld(): World {
  const level = loadLevelOrThrow(
    defineLevel({
      id: 'shop',
      seed: 'shop',
      time: { start: '23:00', ticksPerMinute: 10 },
      loop: { endsAfter: [{ type: 'closing' }], aftermathMinutes: 0, hardLimitMinutes: 60, win: [{ type: 'fact', key: 'closed', equals: true }] },
      map: shopMap(),
      places: [{ id: 'street' }, { id: 'shop' }, { id: 'cellar' }, { id: 'roof' }],
      travel: { defaultMinutes: 1 },
      facts: { closed: false },
      npcs: [],
    }),
    { rules },
  );
  return new World(level, rules);
}

const at = (column: number, row: number, level = 0): NavPoint => ({ level, x: column + 0.5, z: row + 0.5 });
const spot = ({ level, x, z }: DetectivePose): NavPoint => ({ level, x, z });

function distance(a: DetectivePose, b: DetectivePose): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

function expectNear(actual: { x: number; z: number }, expected: { x: number; z: number }): void {
  expect(actual.x).toBeCloseTo(expected.x, 9);
  expect(actual.z).toBeCloseTo(expected.z, 9);
}

/** Steps until the detective stops moving, checking every step keeps to the pace and the floor. */
function walkUntilStill(world: World, maxTicks = 500): DetectivePose[] {
  const detective = world.detective!;
  const poses: DetectivePose[] = [];
  for (let tick = 0; tick < maxTicks; tick++) {
    world.step();
    if (!detective.moving) return poses;
    const pose = detective.pose;
    expect(distance(detective.previous, pose)).toBeLessThanOrEqual(stride + 1e-9);
    if (!pose.climbing) {
      expect(detective.grid.isOpen(detective.grid.cellOf(spot(pose))), JSON.stringify(pose)).toBe(true);
    }
    poses.push(pose);
  }
  throw new Error(`Still walking after ${maxTicks} ticks`);
}

describe('Detective', () => {
  it('starts at the map start, facing its way, and keeps detective.place', () => {
    const world = shopWorld();

    expect(world.detective!.pose).toEqual({ level: 0, x: 3.5, y: 0, z: 4.5, facing: { x: 0, z: -1 }, climbing: null });
    expect(world.facts.get('detective.place')).toBe('street');
  });

  it('applies intents at the start of the next tick, then walks a route at a fixed pace', () => {
    const world = shopWorld();
    const detective = world.detective!;
    const target = { level: 0, x: 1.2, z: 1.7 };
    const route = detective.grid.route(spot(detective.pose), target)!;
    const length = route.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route[index].x, point.z - route[index].z), 0);

    world.input({ type: 'walk-to', target });
    expect(detective.pose).toMatchObject({ x: 3.5, z: 4.5 });
    expect(detective.route).toEqual([]);

    const poses = walkUntilStill(world);

    expect(poses).toHaveLength(Math.ceil(length / stride));
    expect(spot(detective.pose)).toEqual(target);
    expect(detective.route).toEqual([]);
    expect(world.facts.get('detective.place')).toBe('shop');
    expect(world.events.log.filter((event) => event.type === 'detective-arrived')).toMatchObject([
      { type: 'detective-arrived', payload: { place: 'shop', from: 'street' } },
    ]);
  });

  it('keeps its place in a doorway', () => {
    const world = shopWorld();

    world.input({ type: 'walk-to', target: at(3, 3) });
    walkUntilStill(world);

    expect(world.detective!.grid.map.floors[1].cells[3 * 8 + 3].kind).toBe('door');
    expect(world.detective!.place).toBe('street');
  });

  it('walks in a direction, sliding along walls, until told otherwise', () => {
    const world = shopWorld();
    const detective = world.detective!;
    const diagonal = stride * Math.SQRT1_2;

    world.input({ type: 'walk', direction: { x: 3, z: 3 } });
    world.step();
    expectNear(detective.pose, { x: 3.5 + diagonal, z: 4.5 + diagonal });
    expectNear(detective.pose.facing, { x: Math.SQRT1_2, z: Math.SQRT1_2 });

    for (let tick = 0; tick < 40; tick++) world.step();
    // The ladder at the end of the street is only taken by a route.
    expectNear(detective.pose, { x: 7.999, z: 4.999 });
    expect(detective.pose).toMatchObject({ level: 0, climbing: null });
    expect(detective.moving).toBe(false);

    world.input({ type: 'walk', direction: { x: -1, z: 0 } });
    world.step();
    expectNear(detective.pose, { x: 7.999 - stride, z: 4.999 });
    world.input({ type: 'stop' });
    world.step();
    expect(detective.moving).toBe(false);
  });

  it('never squeezes between walls that meet at a corner', () => {
    const map = parseMap({
      cellSize: 1,
      storeyHeight: 3,
      legend: { '.': { area: 'room' }, S: { area: 'room', marker: 'start' }, o: { area: 'closet' } },
      floors: [{ level: 0, rows: ['#####', '#.S##', '###o#', '#####'] }],
      start: { marker: 'start', facing: 'east' },
    });
    const detective = new Detective(new NavGrid(map), { facts: new FactStore(), events: new EventSystem() });

    detective.queue({ type: 'walk', direction: { x: 1, z: 1 } });
    for (let tick = 0; tick < 20; tick++) detective.update();

    expectNear(detective.pose, { x: 2.999, z: 1.999 });
    expect(detective.place).toBe('room');
  });

  it('takes a stair by walking into it, and comes back up the same way', () => {
    const world = shopWorld();
    const detective = world.detective!;
    world.input({ type: 'walk-to', target: at(3, 1) });
    walkUntilStill(world);

    world.input({ type: 'walk', direction: { x: 1, z: 0 } });
    const down = walkUntilStill(world);
    const onStair = down.filter((pose) => pose.climbing === 'stair');

    expect(onStair.length).toBeGreaterThan(0);
    expect(onStair.every((pose) => pose.level === 0 && pose.y < 0 && pose.y > -3)).toBe(true);
    expectNear(detective.pose, { x: 6.999, z: 1.5 });
    expect(detective.pose).toMatchObject({ level: -1, y: -3, climbing: null });
    expect(detective.place).toBe('cellar');

    world.input({ type: 'walk', direction: { x: -1, z: 0 } });
    for (let tick = 0; tick < 40; tick++) world.step();

    expectNear(detective.pose, { x: 1.001, z: 1.5 });
    expect(detective.pose).toMatchObject({ level: 0, y: 0 });
    expect(world.events.log.filter((event) => event.type === 'detective-arrived').map((event) => event.payload.place)).toEqual([
      'shop',
      'cellar',
      'shop',
    ]);
  });

  it('climbs ladders on a route, and replans from the far end when told to go elsewhere mid-climb', () => {
    const world = shopWorld();
    const detective = world.detective!;
    world.input({ type: 'walk-to', target: at(2, 1, 1) });

    let pose = detective.pose;
    while (pose.climbing !== 'ladder') {
      world.step();
      pose = detective.pose;
    }
    world.input({ type: 'walk-to', target: at(5, 4) });
    world.step();
    expect(detective.pose.climbing).toBe('ladder');
    expect(detective.route.map((point) => point.level)).toEqual([0, 0]);

    const rest = walkUntilStill(world);

    // It turns back down the ladder in the tick it reaches the top.
    expect(Math.max(...rest.map((step) => step.y))).toBeGreaterThan(3 - stride);
    expect(spot(detective.pose)).toEqual(at(5, 4));
    expect(detective.place).toBe('street');
    expect(world.events.log.filter((event) => event.type === 'detective-arrived').map((event) => event.payload.place)).toEqual([
      'roof',
      'street',
    ]);
  });

  it('cancels a route when walking in a direction, and ignores routes to nowhere', () => {
    const world = shopWorld();
    const detective = world.detective!;

    world.input({ type: 'walk-to', target: at(1, 1) });
    world.step();
    expect(detective.route.length).toBeGreaterThan(0);

    world.input({ type: 'walk-to', target: at(0, 0) });
    world.input({ type: 'walk-to', target: { level: 4, x: 1, z: 1 } });
    world.step();
    expect(detective.route.length).toBeGreaterThan(0);

    world.input({ type: 'walk', direction: { x: 0, z: 1 } });
    world.step();
    expect(detective.route).toEqual([]);
  });

  it('is rebuilt at the start for every loop', () => {
    const world = shopWorld();
    world.input({ type: 'walk-to', target: at(1, 1) });
    walkUntilStill(world);

    expect(new World(world.level, rules).detective!.pose).toEqual(shopWorld().detective!.pose);
    expect(() => new World({ ...world.level, map: undefined }, rules).input({ type: 'stop' })).toThrow('has no map');
  });
});
