import type { Notebook, NotebookEntry } from '../notebook/notebook';
import { tickToClock, type TimeScale } from '../sim/time';
import type { Localizer } from './i18n/localizer';

export type NotebookView = 'time' | 'person';

export interface NotebookLine {
  /** The entry's ID, for pinning and crossing off. */
  readonly id: number;
  /** When it was observed and in which loops. */
  readonly meta: string;
  readonly text: string;
  readonly pinned: boolean;
  readonly struck: boolean;
}

export interface NotebookSection {
  readonly title?: string;
  readonly lines: readonly NotebookLine[];
}

/**
 * The notebook as it reads in the current language. Pinned notes come first, then conclusions, as
 * they matter most.
 */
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

  const words = (entry: NotebookEntry, as: NotebookView): { meta: string; text: string } => {
    const meta = [clock(entry), loops(entry)];
    switch (entry.kind) {
      case 'sighting':
        return {
          meta: meta.join(' · '),
          text:
            as === 'person'
              ? place(entry.place)
              : localizer.format('notebook-sighting', { person: person(entry.who), place: place(entry.place) }),
        };
      case 'heard': {
        const args = { person: person(entry.who), place: place(entry.place), line: localizer.format(entry.line) };
        return {
          meta: meta.join(' · '),
          text: localizer.format(as === 'person' ? 'notebook-heard-there' : 'notebook-heard', args),
        };
      }
      case 'clue':
        if (as === 'time') meta.splice(1, 0, localizer.format('notebook-clue'));
        return { meta: meta.join(' · '), text: localizer.format(entry.text) };
      case 'deduction':
        // Worked out rather than seen, so it has no time of its own.
        return { meta: loops(entry), text: localizer.format(entry.text) };
    }
  };

  const section = (title: string | undefined, entries: readonly NotebookEntry[], as = view): NotebookSection[] => {
    const lines = entries.map((entry) => ({ id: entry.id, ...words(entry, as), pinned: entry.pinned, struck: entry.struck }));
    return lines.length ? [{ title, lines }] : [];
  };
  const unpinned = (entries: readonly NotebookEntry[]) => entries.filter((entry) => !entry.pinned);
  const timeline = notebook.timeline();
  // Out of their groups, pinned notes are worded in full.
  const pinned = section(
    localizer.format('notebook-pinned'),
    timeline.filter((entry) => entry.pinned),
    'time',
  );
  const rest = unpinned(timeline);
  const conclusions = section(
    localizer.format('notebook-conclusions'),
    rest.filter((entry) => entry.kind === 'deduction'),
  );

  if (view === 'time') {
    return [...pinned, ...conclusions, ...section(undefined, rest.filter((entry) => entry.kind !== 'deduction'))];
  }
  return [
    ...pinned,
    ...conclusions,
    ...notebook.people().flatMap((who) => section(person(who), unpinned(notebook.timeline(who)))),
    ...section(
      localizer.format('notebook-clues'),
      rest.filter((entry) => entry.kind === 'clue'),
    ),
  ];
}
