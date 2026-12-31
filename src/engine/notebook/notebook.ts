import type { Tick } from '../sim/time';

interface EntryBase {
  /** Unique within one notebook, in the order first recorded. */
  readonly id: number;
  /** The loops it was observed in, in order. */
  loops: number[];
  /** Ticks into the loop, so times read the same in every loop. */
  start: Tick;
  pinned: boolean;
  struck: boolean;
}

/** Someone seen in one place, from `start` to `end`. */
export interface SightingEntry extends EntryBase {
  readonly kind: 'sighting';
  readonly who: string;
  readonly place: string;
  end: Tick;
}

/** A line overheard, as a message ID. */
export interface HeardEntry extends EntryBase {
  readonly kind: 'heard';
  readonly who: string;
  readonly line: string;
  readonly place: string;
}

/** Something learned (a clue) or worked out from clues (a deduction). `text` is a message ID. */
export interface NoteEntry extends EntryBase {
  readonly kind: 'clue' | 'deduction';
  readonly key: string;
  readonly text: string;
}

export type NotebookEntry = SightingEntry | HeardEntry | NoteEntry;

export interface NotebookData {
  readonly entries: readonly NotebookEntry[];
}

export interface Deduction {
  readonly id: string;
  readonly text: string;
  /** Clues or deductions that must all be held. */
  readonly needs: readonly string[];
}

const copy = (entry: NotebookEntry): NotebookEntry => ({ ...entry, loops: [...entry.loops] });

function addLoop(entry: NotebookEntry, loop: number): void {
  if (!entry.loops.includes(loop)) {
    entry.loops.push(loop);
  }
}

/**
 * What the detective knows (technical spec section 8). It persists across loops, so observations of
 * the same thing at about the same time, in any loop, are kept as one entry. `gap` is how close in
 * ticks two observations must be to count as the same.
 */
export class Notebook {
  private items: NotebookEntry[] = [];
  private nextId = 1;

  constructor(
    private readonly gap: Tick,
    data: NotebookData = { entries: [] },
  ) {
    this.load(data);
  }

  /** Replaces everything with the contents of a saved notebook. */
  load(data: NotebookData): void {
    this.items = data.entries.map(copy);
    this.nextId = this.items.reduce((max, entry) => Math.max(max, entry.id + 1), 1);
  }

  /** Every entry, in the order first recorded. */
  get entries(): readonly NotebookEntry[] {
    return this.items;
  }

  /** Records that `who` was seen in `place` at `tick`, extending an earlier sighting if close to it. */
  sight(loop: number, who: string, place: string, tick: Tick): void {
    const matches = this.items.filter(
      (entry): entry is SightingEntry =>
        entry.kind === 'sighting' &&
        entry.who === who &&
        entry.place === place &&
        tick >= entry.start - this.gap &&
        tick <= entry.end + this.gap,
    );
    const [first, ...others] = matches;
    if (!first) {
      this.items.push({ kind: 'sighting', id: this.nextId++, who, place, start: tick, end: tick, loops: [loop], pinned: false, struck: false });
      return;
    }
    first.start = Math.min(first.start, tick);
    first.end = Math.max(first.end, tick);
    addLoop(first, loop);
    // The new tick can join two sightings that were apart until now.
    for (const other of others) {
      first.start = Math.min(first.start, other.start);
      first.end = Math.max(first.end, other.end);
      for (const seen of other.loops) addLoop(first, seen);
      first.loops.sort((a, b) => a - b);
      first.pinned ||= other.pinned;
      first.struck &&= other.struck;
      this.items.splice(this.items.indexOf(other), 1);
    }
  }

  /** Records a line heard from `who` in `place`, unless it was heard at about this time before. */
  hear(loop: number, who: string, line: string, place: string, tick: Tick): void {
    const same = this.items.find(
      (entry) =>
        entry.kind === 'heard' &&
        entry.who === who &&
        entry.line === line &&
        entry.place === place &&
        Math.abs(entry.start - tick) <= this.gap,
    );
    if (same) {
      addLoop(same, loop);
      return;
    }
    this.items.push({ kind: 'heard', id: this.nextId++, who, line, place, start: tick, loops: [loop], pinned: false, struck: false });
  }

  /** Records a clue or deduction. Returns whether it is new. */
  learn(loop: number, kind: NoteEntry['kind'], key: string, text: string, tick: Tick): boolean {
    const known = this.items.find((entry) => (entry.kind === 'clue' || entry.kind === 'deduction') && entry.key === key);
    if (known) {
      addLoop(known, loop);
      return false;
    }
    this.items.push({ kind, id: this.nextId++, key, text, start: tick, loops: [loop], pinned: false, struck: false });
    return true;
  }

  /** Whether a clue or deduction is held. */
  knows(key: string): boolean {
    return this.items.some((entry) => (entry.kind === 'clue' || entry.kind === 'deduction') && entry.key === key);
  }

  /** Makes every deduction whose clues are all held, including ones that follow from others. */
  deduce(loop: number, deductions: readonly Deduction[], tick: Tick): Deduction[] {
    const made: Deduction[] = [];
    let found = true;
    while (found) {
      found = false;
      for (const deduction of deductions) {
        if (this.knows(deduction.id) || !deduction.needs.every((key) => this.knows(key))) continue;
        this.learn(loop, 'deduction', deduction.id, deduction.text, tick);
        made.push(deduction);
        found = true;
      }
    }
    return made;
  }

  pin(id: number, pinned: boolean): void {
    const entry = this.items.find((item) => item.id === id);
    if (entry) entry.pinned = pinned;
  }

  strike(id: number, struck: boolean): void {
    const entry = this.items.find((item) => item.id === id);
    if (entry) entry.struck = struck;
  }

  /** Entries in the order things happen in the hour, optionally only those about `who`. */
  timeline(who?: string): NotebookEntry[] {
    return this.items
      .filter((entry) => who === undefined || ('who' in entry && entry.who === who))
      .sort((a, b) => a.start - b.start || a.id - b.id);
  }

  /** Everyone there is a sighting or line about, in the order first noted. */
  people(): string[] {
    return [...new Set(this.items.flatMap((entry) => ('who' in entry ? [entry.who] : [])))];
  }

  toJSON(): NotebookData {
    return { entries: this.items.map(copy) };
  }
}
