import { describe, expect, it } from 'vitest';

import { Notebook } from '../notebook/notebook';
import { createTimeScale } from '../sim/time';
import { engineMessages } from './i18n/engineMessages';
import { Localizer } from './i18n/localizer';
import { notebookSections } from './notebookSections';

const time = createTimeScale('23:00', 100);
const localizer = new Localizer(engineMessages);
localizer.addResource(
  'en',
  'person-lou = Lou\nperson-eddie = Eddie\nplace-alley = Alley\nline-in = It’s in.\nclue-a = A clue.\nsum = So.',
);

function filled(): Notebook {
  const notebook = new Notebook(time.ticksPerMinute);
  notebook.hear(1, 'lou', 'line-in', 'alley', 1800);
  notebook.sight(1, 'eddie', 'alley', 900);
  notebook.sight(1, 'eddie', 'alley', 960);
  notebook.sight(1, 'eddie', 'alley', 1050);
  notebook.sight(2, 'eddie', 'alley', 1000);
  notebook.learn(1, 'clue', 'a', 'clue-a', 1900);
  notebook.learn(1, 'deduction', 'b', 'sum', 1900);
  return notebook;
}

describe('notebookSections', () => {
  it('lists conclusions, then everything else in the order it happens', () => {
    expect(notebookSections(filled(), localizer, time, 'time')).toMatchObject([
      { title: 'Conclusions', lines: [{ meta: 'Loop 1', text: 'So.' }] },
      {
        title: undefined,
        lines: [
          { meta: '23:09–23:10 · Loops 1, 2', text: 'Eddie — Alley' },
          { meta: '23:18 · Loop 1', text: 'Lou (Alley): “It’s in.”' },
          { meta: '23:19 · Clue · Loop 1', text: 'A clue.' },
        ],
      },
    ]);
  });

  it('groups what was seen and heard by person', () => {
    const sections = notebookSections(filled(), localizer, time, 'person');

    expect(sections.map((section) => section.title)).toEqual(['Conclusions', 'Lou', 'Eddie', 'Clues']);
    expect(sections[1].lines).toMatchObject([{ meta: '23:18 · Loop 1', text: 'Alley: “It’s in.”' }]);
    expect(sections[2].lines).toMatchObject([{ meta: '23:09–23:10 · Loops 1, 2', text: 'Alley' }]);
  });

  it('moves pinned notes to the top, worded in full, and keeps crossed-off ones in place', () => {
    const notebook = filled();
    const [conclusion, heard] = notebookSections(notebook, localizer, time, 'person').flatMap((section) => section.lines);
    notebook.pin(heard.id, true);
    notebook.strike(conclusion.id, true);

    const sections = notebookSections(notebook, localizer, time, 'person');

    expect(sections.map((section) => section.title)).toEqual(['Pinned', 'Conclusions', 'Eddie', 'Clues']);
    expect(sections[0].lines).toMatchObject([{ id: heard.id, text: 'Lou (Alley): “It’s in.”', pinned: true }]);
    expect(sections[1].lines).toMatchObject([{ id: conclusion.id, struck: true }]);
  });

  it('is empty when nothing is noted', () => {
    expect(notebookSections(new Notebook(100), localizer, time, 'time')).toEqual([]);
  });
});
