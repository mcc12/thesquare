import { describe, expect, it } from 'vitest';

import { EventSystem } from '../events/events';
import { adjacentAreas } from '../nav/adjacency';
import { parseMap, type MapDefinition } from '../nav/map';
import { NavGrid } from '../nav/path';
import { Perception, type Body } from './perception';

// A room with a window onto the street and a wall beside it, and a walled yard with no way through.
const definition: MapDefinition = {
  cellSize: 1,
  storeyHeight: 3,
  legend: {
    s: { area: 'street' },
    S: { area: 'street', marker: 'start' },
    r: { area: 'room' },
    y: { area: 'yard' },
  },
  floors: [{ level: 0, rows: ['rrr#yyy', 'rrr#yyy', '#=##+##', 'Sssssss'] }],
  buildings: [{ id: 'house', storeys: 1, areas: ['room'] }],
  start: { marker: 'start', facing: 'north' },
};
const map = parseMap(definition);

function setUp(spots: Record<string, [number, number]>) {
  const grid = new NavGrid(map);
  const events = new EventSystem();
  const bodies = new Map<string, Body>();
  const move = (id: string, spot: [number, number] | null): void => {
    if (!spot) {
      bodies.delete(id);
      return;
    }
    const [column, row] = spot;
    const position = grid.pointAt({ level: 0, column, row });
    const area = map.floors[0].cells[row * map.columns + column].area!;
    bodies.set(id, { position, place: area });
  };
  for (const [id, spot] of Object.entries(spots)) move(id, spot);
  const perception = new Perception({ grid, events, people: Object.keys(spots), body: (id) => bodies.get(id) });
  const look = (): string[] => {
    const from = events.log.length;
    perception.update();
    events.process(events.now);
    return events.log.slice(from).map(({ type, payload }) => `${type} ${payload.by} ${payload.who}`);
  };
  const heard = (type: string, payload: Record<string, string>): string[] => {
    const from = events.log.length;
    events.emit(type, payload);
    events.process(events.now);
    return events.log
      .slice(from)
      .filter((event) => event.type === 'heard')
      .map((event) => String(event.payload.by));
  };
  return { perception, events, move, look, heard };
}

describe('perception', () => {
  it('sees through windows and doors but not walls', () => {
    const { perception, look } = setUp({ inside: [1, 0], passer: [1, 3], behind: [4, 0], outside: [4, 3] });

    look();

    expect(perception.sees('inside', 'passer')).toBe(true);
    expect(perception.sees('passer', 'inside')).toBe(true);
    expect(perception.sees('behind', 'outside')).toBe(true);
    expect(perception.sees('inside', 'behind')).toBe(false);
  });

  it('reports people coming into and out of view once', () => {
    const { move, look } = setUp({ a: [1, 0], b: [1, 3] });

    expect(look()).toEqual(['saw a b', 'saw b a']);
    expect(look()).toEqual([]);
    move('b', null);
    expect(look()).toEqual(['lost-sight a b', 'lost-sight b a']);
  });

  it('hears talk in the same or the next area, but not through a plain wall', () => {
    const { heard } = setUp({ speaker: [0, 0], near: [2, 1], window: [0, 3], yard: [4, 0] });

    expect(heard('npc-said', { npc: 'speaker', line: 'hello' })).toEqual(['near', 'window']);
    expect(heard('noise', { area: 'yard', sound: 'bang' })).toEqual(['window', 'yard']);
  });

  it('joins areas across doors and windows', () => {
    const adjacent = adjacentAreas(map);

    expect([...adjacent.get('room')!]).toEqual(['street']);
    expect([...adjacent.get('yard')!]).toEqual(['street']);
  });
});
