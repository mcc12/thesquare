import type { FlagValues } from '../loader/types';
import type { NotebookData } from '../notebook/notebook';
import { isLanguage } from '../ui/i18n/languages';
import { pronounSets, type DetectiveProfile } from './profile';
import type { KeyValueStore } from './settings';

/**
 * What the detective knows, not the middle of a loop: loading starts loop `loop` afresh. Holds
 * message IDs, never text, so it reads in any language.
 */
export interface SaveGame {
  readonly story: string;
  readonly level: string;
  readonly loop: number;
  /** Flags confirmed from earlier levels. */
  readonly flags: FlagValues;
  readonly detective: DetectiveProfile;
  readonly notebook: NotebookData;
}

/** Manual slots, plus the automatic save written at each reset. */
export const manualSlots = ['1', '2', '3'] as const;
export type SlotId = (typeof manualSlots)[number] | 'auto';

/** A slot's contents. `unreadable` is corrupt data, or a save from a newer version of the game. */
export type SlotContents = SaveGame | 'unreadable' | null;

const version = 1;
const storageKey = (slot: SlotId): string => `the-square.save.${slot}`;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isValues = <T>(value: unknown, test: (item: unknown) => item is T): value is Record<string, T> =>
  isObject(value) && Object.values(value).every(test);
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';

function isProfile(value: unknown): value is DetectiveProfile {
  if (!isObject(value) || !isText(value.name) || !(pronounSets as readonly unknown[]).includes(value.pronouns)) return false;
  const { custom } = value;
  return (
    isValues(value.appearance, isCount) &&
    (custom === undefined ||
      (isObject(custom) && isLanguage(custom.language) && isValues(custom.forms, isText) && isFlag(custom.plural)))
  );
}

function isEntry(value: unknown): boolean {
  if (!isObject(value)) return false;
  const { kind, id, loops, start, pinned, struck } = value;
  if (!isCount(id) || !Array.isArray(loops) || !loops.every(isCount) || !isCount(start) || !isFlag(pinned) || !isFlag(struck)) {
    return false;
  }
  if (kind === 'sighting') return isText(value.who) && isText(value.place) && isCount(value.end);
  if (kind === 'heard') return isText(value.who) && isText(value.place) && isText(value.line);
  return (kind === 'clue' || kind === 'deduction') && isText(value.key) && isText(value.text);
}

function isSave(value: unknown): value is SaveGame {
  return (
    isObject(value) &&
    isText(value.story) &&
    isText(value.level) &&
    isCount(value.loop) &&
    value.loop >= 1 &&
    isValues(value.flags, isFlag) &&
    isProfile(value.detective) &&
    isObject(value.notebook) &&
    Array.isArray(value.notebook.entries) &&
    value.notebook.entries.every(isEntry)
  );
}

export function readSlot(store: KeyValueStore | undefined, slot: SlotId): SlotContents {
  let raw: string | null = null;
  try {
    raw = store?.getItem(storageKey(slot)) ?? null;
    if (raw === null) return null;
    const data: unknown = JSON.parse(raw);
    if (!isObject(data) || data.version !== version || !isSave(data.game)) return 'unreadable';
    return data.game;
  } catch {
    return raw === null ? null : 'unreadable';
  }
}

/** Returns false if the browser would not store it, such as when storage is full or blocked. */
export function writeSlot(store: KeyValueStore | undefined, slot: SlotId, game: SaveGame): boolean {
  try {
    if (!store) return false;
    store.setItem(storageKey(slot), JSON.stringify({ version, game }));
    return true;
  } catch {
    return false;
  }
}
