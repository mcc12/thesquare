import type { Notebook, NotebookEntry } from '../notebook/notebook';
import { tickToClock, type TimeScale } from '../sim/time';
import type { Localizer } from './i18n/localizer';

export type NotebookView = 'time' | 'person';

export interface NotebookLine {
  /** When it was observed and in which loops. */
  readonly meta: string;
  readonly text: string;
}

export interface NotebookSection {
  readonly title?: string;
  readonly lines: readonly NotebookLine[];
}

/** The notebook as it reads in the current language. Conclusions come first, as they matter most. */
export function notebookSections(
  notebook: Notebook,
  localizer: Localizer,
  time: TimeScale,
  view: NotebookView,
): NotebookSection[] {
  const person = (who: string): string => localizer.format(`person-${who}`);
  const place = (area: string): string => localizer.format(`place-${area}`);
  const loops = (entry: NotebookEntry): string =>
    localizer.format('notebook-loops', { loops: entry.loops.join(', '), count: entry.loops.length });
  const clock = (entry: NotebookEntry): string => {
    const start = tickToClock(time, entry.start);
    const end = entry.kind === 'sighting' ? tickToClock(time, entry.end) : start;
    return start === end ? start : `${start}–${end}`;
  };

  const line = (entry: NotebookEntry): NotebookLine => {
    const meta = [clock(entry), loops(entry)];
    switch (entry.kind) {
      case 'sighting':
        return {
          meta: meta.join(' · '),
          text:
            view === 'person'
              ? place(entry.place)
              : localizer.format('notebook-sighting', { person: person(entry.who), place: place(entry.place) }),
        };
      case 'heard': {
        const args = { person: person(entry.who), place: place(entry.place), line: localizer.format(entry.line) };
        return {
          meta: meta.join(' · '),
          text: localizer.format(view === 'person' ? 'notebook-heard-there' : 'notebook-heard', args),
        };
      }
      case 'clue':
        if (view === 'time') meta.splice(1, 0, localizer.format('notebook-clue'));
        return { meta: meta.join(' · '), text: localizer.format(entry.text) };
      case 'deduction':
        // Worked out rather than seen, so it has no time of its own.
        return { meta: loops(entry), text: localizer.format(entry.text) };
    }
  };

  const timeline = notebook.timeline();
  const section = (title: string | undefined, entries: readonly NotebookEntry[]): NotebookSection[] =>
    entries.length ? [{ title, lines: entries.map(line) }] : [];
  const conclusions = section(
    localizer.format('notebook-conclusions'),
    timeline.filter((entry) => entry.kind === 'deduction'),
  );

  if (view === 'time') {
    return [...conclusions, ...section(undefined, timeline.filter((entry) => entry.kind !== 'deduction'))];
  }
  return [
    ...conclusions,
    ...notebook.people().flatMap((who) => section(person(who), notebook.timeline(who))),
    ...section(
      localizer.format('notebook-clues'),
      timeline.filter((entry) => entry.kind === 'clue'),
    ),
  ];
}
