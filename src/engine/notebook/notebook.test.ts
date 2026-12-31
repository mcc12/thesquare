import { describe, expect, it } from 'vitest';

import { Notebook } from './notebook';

const gap = 100;

describe('the notebook', () => {
  it('keeps one sighting for the same person in the same place at about the same time, across loops', () => {
    const notebook = new Notebook(gap);
    for (let tick = 500; tick <= 600; tick++) notebook.sight(1, 'lou', 'alley', tick);
    notebook.sight(2, 'lou', 'alley', 650);
    notebook.sight(2, 'lou', 'alley', 900);
    notebook.sight(2, 'lou', 'street', 610);

    expect(notebook.timeline('lou')).toMatchObject([
      { place: 'alley', start: 500, end: 650, loops: [1, 2] },
      { place: 'street', start: 610, end: 610, loops: [2] },
      { place: 'alley', start: 900, end: 900, loops: [2] },
    ]);
  });

  it('joins sightings that a later one bridges, keeping pins and only full crossings-out', () => {
    const notebook = new Notebook(gap);
    notebook.sight(2, 'lou', 'alley', 100);
    notebook.sight(1, 'lou', 'alley', 300);
    const [first, second] = notebook.entries;
    notebook.pin(second.id, true);
    notebook.strike(first.id, true);
    notebook.sight(3, 'lou', 'alley', 200);

    expect(notebook.entries).toEqual([
      expect.objectContaining({ id: first.id, start: 100, end: 300, loops: [1, 2, 3], pinned: true, struck: false }),
    ]);
  });

  it('records a line once per time it is said', () => {
    const notebook = new Notebook(gap);
    notebook.hear(1, 'lou', 'lou-call', 'phone-booth', 1000);
    notebook.hear(2, 'lou', 'lou-call', 'phone-booth', 1050);
    notebook.hear(2, 'lou', 'lou-call', 'phone-booth', 2000);

    expect(notebook.timeline()).toMatchObject([
      { start: 1000, loops: [1, 2] },
      { start: 2000, loops: [2] },
    ]);
    expect(notebook.people()).toEqual(['lou']);
  });

  it('works out deductions once their clues are all held, including ones that build on others', () => {
    const notebook = new Notebook(gap);
    const deductions = [
      { id: 'unaware', text: 'unaware-text', needs: ['stock', 'bomb'] },
      { id: 'bomb', text: 'bomb-text', needs: ['clock', 'swap'] },
    ];
    notebook.learn(1, 'clue', 'stock', 'stock-text', 10);
    notebook.learn(1, 'clue', 'clock', 'clock-text', 20);

    expect(notebook.deduce(1, deductions, 20)).toEqual([]);
    expect(notebook.learn(2, 'clue', 'swap', 'swap-text', 30)).toBe(true);
    expect(notebook.learn(2, 'clue', 'clock', 'clock-text', 30)).toBe(false);
    expect(notebook.deduce(2, deductions, 30).map((deduction) => deduction.id)).toEqual(['bomb', 'unaware']);
    expect(notebook.knows('unaware')).toBe(true);
  });

  it('round-trips through its saved form without sharing state', () => {
    const notebook = new Notebook(gap);
    notebook.sight(1, 'lou', 'alley', 500);
    notebook.learn(1, 'clue', 'swap', 'swap-text', 500);
    const saved = JSON.parse(JSON.stringify(notebook.toJSON()));
    const loaded = new Notebook(gap, saved);
    loaded.sight(2, 'lou', 'alley', 500);
    loaded.hear(2, 'lou', 'lou-call', 'phone-booth', 900);

    expect(notebook.entries[0].loops).toEqual([1]);
    expect(loaded.entries.map((entry) => entry.id)).toEqual([1, 2, 3]);
  });
});
