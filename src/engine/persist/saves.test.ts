import { describe, expect, it } from 'vitest';

import { Notebook } from '../notebook/notebook';
import { defaultProfile } from './profile';
import { readSlot, writeSlot, type SaveGame } from './saves';
import type { KeyValueStore } from './settings';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

function game(): SaveGame {
  const notebook = new Notebook(10);
  notebook.sight(1, 'lou', 'alley', 0);
  notebook.hear(1, 'lou', 'lou-call', 'phone-booth', 40);
  notebook.learn(2, 'clue', 'lou-call', 'clue-lou-call', 40);
  return {
    story: 'sixpenny-block',
    level: 'sixpenny-block-1',
    loop: 3,
    flags: { salAlive: false },
    detective: {
      ...defaultProfile(),
      name: 'Mabel',
      pronouns: 'custom',
      custom: { language: 'en', forms: { subject: 'xe' }, plural: false },
      appearance: { hat: 2 },
    },
    notebook: notebook.toJSON(),
  };
}

describe('save slots', () => {
  it('round-trips a game, keeping slots apart', () => {
    const store = memoryStore();
    const saved = game();

    expect(writeSlot(store, '2', saved)).toBe(true);
    expect(readSlot(store, '2')).toEqual(saved);
    expect(readSlot(store, '1')).toBeNull();
    expect(readSlot(store, 'auto')).toBeNull();
  });

  it('calls corrupt data, newer versions and missing parts unreadable rather than empty', () => {
    const store = memoryStore();
    writeSlot(store, '1', game());
    const good = JSON.parse(store.data.get('the-square.save.1')!);
    const unreadable = (raw: unknown): unknown => {
      store.data.set('the-square.save.1', typeof raw === 'string' ? raw : JSON.stringify(raw));
      return readSlot(store, '1');
    };

    expect(unreadable('{')).toBe('unreadable');
    expect(unreadable({ ...good, version: 2 })).toBe('unreadable');
    expect(unreadable({ ...good, game: { ...good.game, loop: 0 } })).toBe('unreadable');
    expect(unreadable({ ...good, game: { ...good.game, detective: { name: 'Mabel' } } })).toBe('unreadable');
    expect(unreadable({ ...good, game: { ...good.game, notebook: { entries: [{ kind: 'sighting', id: 1 }] } } })).toBe('unreadable');
  });

  it('reports when the browser will not store it', () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    };

    expect(writeSlot(full, '1', game())).toBe(false);
    expect(writeSlot(undefined, '1', game())).toBe(false);
  });
});
