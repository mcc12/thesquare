import { isLanguage, type Language } from '../ui/i18n/languages';

/** Player settings. A missing language means "follow the browser". */
export interface Settings {
  language?: Language;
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
    const language = 'language' in data ? data.language : undefined;
    return isLanguage(language) ? { language } : {};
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
