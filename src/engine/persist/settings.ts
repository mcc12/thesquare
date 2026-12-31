import { isLanguage, type Language } from '../ui/i18n/languages';

export const textSizes = { normal: 1, large: 1.15, larger: 1.3 } as const;
export type TextSize = keyof typeof textSizes;

/** Sound volume is chosen in these steps, as a percentage. */
export const volumeSteps = [0, 25, 50, 75, 100] as const;

/** What a setting is when the player hasn't chosen it. */
export const defaultSettings = { textSize: 'normal' as TextSize, volume: 75, soundCaptions: true };

/** Player settings. A missing value means the default, and a missing language "follow the browser". */
export interface Settings {
  language?: Language;
  textSize?: TextSize;
  volume?: number;
  soundCaptions?: boolean;
}

/** The part of `Storage` that settings need, so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const storageKey = 'the-square.settings';
const version = 1;

/** Returns `localStorage`, or undefined where the browser blocks it. */
export function browserStore(): KeyValueStore | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** Loads saved settings. Missing, corrupt or unknown values are ignored rather than thrown. */
export function loadSettings(store: KeyValueStore | undefined): Settings {
  try {
    const data: unknown = JSON.parse(store?.getItem(storageKey) ?? 'null');
    if (typeof data !== 'object' || data === null || !('version' in data) || data.version !== version) {
      return {};
    }
    const saved = data as Record<string, unknown>;
    const settings: Settings = {};
    if (isLanguage(saved.language)) settings.language = saved.language;
    if (typeof saved.textSize === 'string' && Object.hasOwn(textSizes, saved.textSize)) settings.textSize = saved.textSize as TextSize;
    if ((volumeSteps as readonly unknown[]).includes(saved.volume)) settings.volume = saved.volume as number;
    if (typeof saved.soundCaptions === 'boolean') settings.soundCaptions = saved.soundCaptions;
    return settings;
  } catch {
    return {};
  }
}

export function saveSettings(store: KeyValueStore | undefined, settings: Settings): void {
  try {
    store?.setItem(storageKey, JSON.stringify({ version, ...settings }));
  } catch {
    // Storage is full or blocked; the settings last until the page closes.
  }
}
