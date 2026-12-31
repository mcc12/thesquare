import { describe, expect, it } from 'vitest';

import { loadSettings, saveSettings, type KeyValueStore } from './settings';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('settings', () => {
  it('saves and loads the language', () => {
    const store = memoryStore();

    expect(loadSettings(store)).toEqual({});
    saveSettings(store, { language: 'cy' });
    expect(loadSettings(store)).toEqual({ language: 'cy' });
  });

  it('keeps each valid choice and drops the rest', () => {
    const store = memoryStore();

    saveSettings(store, { textSize: 'larger', volume: 0, soundCaptions: false });
    expect(loadSettings(store)).toEqual({ textSize: 'larger', volume: 0, soundCaptions: false });
    store.data.set('the-square.settings', '{"version":1,"language":"de","textSize":"huge","volume":40,"soundCaptions":"no"}');
    expect(loadSettings(store)).toEqual({ language: 'de' });
  });

  it('ignores corrupt data, other versions and unknown languages', () => {
    const store = memoryStore();

    for (const saved of ['{not json', '{"version":2,"language":"de"}', '{"version":1,"language":"fr"}']) {
      store.data.set('the-square.settings', saved);
      expect(loadSettings(store)).toEqual({});
    }
  });

  it('survives storage that throws', () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };

    expect(loadSettings(blocked)).toEqual({});
    expect(() => saveSettings(blocked, { language: 'de' })).not.toThrow();
  });
});
